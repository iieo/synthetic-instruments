//! Absturzprotokoll unter ~/Library/Logs/<identifier>/: eigenes Log, die letzten Aktionen der
//! Oberfläche (Spuren) und die Crashberichte, die macOS für die App und ihren Web-Prozess schreibt.

use std::collections::VecDeque;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Manager, Runtime, Webview};

const LOG_FILE: &str = "synth-studio.log";
const MAX_LOG_BYTES: u64 = 5 * 1024 * 1024;
/// Existiert nur, solange die App läuft, und enthält die letzten Spuren. Liegt sie beim Start noch
/// da, ist die vorige Sitzung abgestürzt oder wurde hart beendet.
const SESSION_FILE: &str = "session.running";
/// Änderungszeit des neuesten schon geprüften macOS-Berichts (Unix-Sekunden).
const SEEN_FILE: &str = "reports.seen";
const CRASH_DIR: &str = "crashes";
const TRAIL_LEN: usize = 60;
/// Beim allerersten Start werden ältere Berichte bis so weit zurück übernommen.
const FIRST_SCAN_DAYS: u64 = 14;

struct CrashLog {
    dir: PathBuf,
    identifier: String,
    process: String,
    write_lock: Mutex<()>,
    scan_lock: Mutex<()>,
    trail: Mutex<VecDeque<String>>,
    notice: Mutex<Option<String>>,
}

static LOG: OnceLock<CrashLog> = OnceLock::new();

fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

fn unix_now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn timestamp() -> String {
    let secs = unix_now();
    let rem = secs % 86_400;
    // Kalenderdatum aus Tagen seit 1970 (Howard Hinnant, civil_from_days).
    let z = (secs / 86_400) as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}Z", rem / 3600, rem % 3600 / 60, rem % 60)
}

fn indent(text: &str) -> String {
    text.lines().map(|l| format!("    {l}")).collect::<Vec<_>>().join("\n")
}

/// Kürzt auf höchstens `max` Bytes, ohne ein Zeichen zu zerschneiden.
pub fn clip(s: &str, max: usize) -> &str {
    if s.len() <= max {
        return s;
    }
    let mut i = max;
    while !s.is_char_boundary(i) {
        i -= 1;
    }
    &s[..i]
}

pub fn log_file() -> Option<PathBuf> {
    LOG.get().map(|l| l.dir.join(LOG_FILE))
}

pub fn write(level: &str, source: &str, message: &str) {
    let Some(log) = LOG.get() else {
        eprintln!("[{level}] [{source}] {message}");
        return;
    };
    let _guard = lock(&log.write_lock);
    let line = format!("{} [{level}] [{source}] {message}\n", timestamp());
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(log.dir.join(LOG_FILE)) {
        let _ = f.write_all(line.as_bytes());
    }
}

/// Merkt sich eine Aktion. Die Spuren landen sofort in der Sitzungsdatei, damit sie einen Absturz
/// des ganzen Prozesses überstehen.
pub fn breadcrumb(text: &str) {
    let Some(log) = LOG.get() else { return };
    let mut trail = lock(&log.trail);
    if trail.len() == TRAIL_LEN {
        trail.pop_front();
    }
    trail.push_back(format!("{} {text}", timestamp()));
    let content: String = trail.iter().map(|l| format!("{l}\n")).collect();
    let _ = fs::write(log.dir.join(SESSION_FILE), content);
}

fn trail_text() -> String {
    LOG.get()
        .map(|l| lock(&l.trail).iter().cloned().collect::<Vec<_>>().join("\n"))
        .filter(|t| !t.is_empty())
        .unwrap_or_else(|| "(keine)".into())
}

fn set_notice(text: &str) {
    if let Some(log) = LOG.get() {
        *lock(&log.notice) = Some(text.into());
    }
}

/// Hinweis für die Oberfläche nach einem Absturz, nur einmal abholbar.
pub fn take_notice() -> Option<String> {
    LOG.get().and_then(|l| lock(&l.notice).take())
}

pub fn init(app: &AppHandle) {
    let Ok(dir) = app.path().app_log_dir() else { return };
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    let process = std::env::current_exe()
        .ok()
        .and_then(|p| p.file_stem().map(|s| s.to_string_lossy().into_owned()))
        .unwrap_or_else(|| "synth-studio".into());
    let log = CrashLog {
        dir: dir.clone(),
        identifier: app.config().identifier.clone(),
        process,
        write_lock: Mutex::new(()),
        scan_lock: Mutex::new(()),
        trail: Mutex::new(VecDeque::new()),
        notice: Mutex::new(None),
    };
    if LOG.set(log).is_err() {
        return;
    }

    let log_path = dir.join(LOG_FILE);
    if fs::metadata(&log_path).is_ok_and(|m| m.len() > MAX_LOG_BYTES) {
        let _ = fs::rename(&log_path, dir.join(format!("{LOG_FILE}.1")));
    }

    if let Ok(prev) = fs::read_to_string(dir.join(SESSION_FILE)) {
        write(
            "WARN",
            "app",
            &format!(
                "Die vorige Sitzung wurde nicht sauber beendet (Absturz oder hart beendet). Letzte Spuren:\n{}",
                indent(prev.trim_end())
            ),
        );
        set_notice("Die vorige Sitzung von Synth Studio wurde nicht sauber beendet.");
    }

    let start = format!("Start: Synth Studio {} (pid {})", app.package_info().version, std::process::id());
    write("INFO", "app", &start);
    breadcrumb(&start);
    install_panic_hook();
    scan_reports(Duration::ZERO);
}

pub fn shutdown() {
    write("INFO", "app", "Sauber beendet");
    if let Some(log) = LOG.get() {
        let _ = fs::remove_file(log.dir.join(SESSION_FILE));
    }
}

fn install_panic_hook() {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let thread = std::thread::current();
        let name = thread.name().unwrap_or("unbenannt");
        let backtrace = std::backtrace::Backtrace::force_capture();
        write("PANIC", "rust", &format!("Thread '{name}': {info}\n{backtrace}"));
        breadcrumb(&format!("Panic in Thread '{name}'"));
        previous(info);
    }));
}

/// WKWebView meldet, dass sein Web-Prozess weg ist (Absturz, Speicher). Ohne Neuladen bliebe das
/// Fenster leer.
pub fn web_content_terminated<R: Runtime>(webview: &Webview<R>) {
    write(
        "ERROR",
        "webview",
        &format!(
            "Der Web-Prozess von '{}' ist abgestürzt, die Oberfläche wird neu geladen. Letzte Spuren:\n{}",
            webview.label(),
            indent(&trail_text())
        ),
    );
    breadcrumb("Web-Prozess abgestürzt, Oberfläche wird neu geladen");
    set_notice("Die Oberfläche von Synth Studio ist abgestürzt und wurde neu geladen.");
    if let Err(e) = webview.reload() {
        write("ERROR", "webview", &format!("Neuladen fehlgeschlagen: {e}"));
    }
    // ReportCrash schreibt den Bericht erst einige Sekunden nach dem Absturz.
    scan_reports(Duration::from_secs(20));
}

/// Übernimmt neue macOS-Crashberichte der App (auch die des Web-Prozesses) ins Log.
pub fn scan_reports(delay: Duration) {
    if !cfg!(target_os = "macos") || LOG.get().is_none() {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(delay);
        let Some(log) = LOG.get() else { return };
        let _guard = lock(&log.scan_lock);
        if let Err(e) = import_reports(log) {
            write("WARN", "app", &format!("macOS-Crashberichte nicht lesbar: {e}"));
        }
    });
}

fn import_reports(log: &CrashLog) -> std::io::Result<()> {
    let Some(home) = std::env::var_os("HOME") else { return Ok(()) };
    let reports = PathBuf::from(home).join("Library/Logs/DiagnosticReports");
    let seen_path = log.dir.join(SEEN_FILE);
    let since = fs::read_to_string(&seen_path)
        .ok()
        .and_then(|s| s.trim().parse::<u64>().ok())
        .unwrap_or_else(|| unix_now().saturating_sub(FIRST_SCAN_DAYS * 86_400));

    let mut newest = since;
    let mut found: Vec<(u64, PathBuf)> = Vec::new();
    for entry in fs::read_dir(&reports)?.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("ips") {
            continue;
        }
        let Ok(modified) = entry.metadata().and_then(|m| m.modified()) else { continue };
        let mtime = modified.duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
        if mtime <= since {
            continue;
        }
        newest = newest.max(mtime);
        found.push((mtime, path));
    }
    found.sort();

    let crashes = log.dir.join(CRASH_DIR);
    for (_, path) in found {
        let Ok(text) = fs::read_to_string(&path) else { continue };
        let Some(summary) = summarize_report(&text, &log.process, &log.identifier) else { continue };
        fs::create_dir_all(&crashes)?;
        let copy = crashes.join(path.file_name().unwrap_or_default());
        fs::write(&copy, &text)?;
        write("CRASH", "macos", &format!("{summary}\n    Bericht: {}", copy.display()));
    }
    fs::write(seen_path, newest.to_string())
}

/// Kurzfassung eines .ips-Berichts (erste Zeile Kopf-JSON, danach der Bericht als JSON), oder
/// None, wenn er nicht zu dieser App gehört.
fn summarize_report(text: &str, process: &str, identifier: &str) -> Option<String> {
    let (_, body) = text.split_once('\n')?;
    let b: serde_json::Value = serde_json::from_str(body).ok()?;
    let s = |k: &str| b.get(k).and_then(|v| v.as_str()).unwrap_or("");
    if s("procName") != process && s("responsibleProc") != process && s("coalitionName") != identifier {
        return None;
    }
    let ex = &b["exception"];
    let mut out = format!(
        "macOS-Crashbericht: {} abgestürzt um {} ({} / {}), lief seit {}",
        s("procName"),
        s("captureTime"),
        ex["type"].as_str().unwrap_or("?"),
        ex["signal"].as_str().unwrap_or("?"),
        s("procLaunch"),
    );
    let images = b["usedImages"].as_array();
    let faulting = b["faultingThread"].as_u64().unwrap_or(0) as usize;
    if let Some(frames) = b["threads"].get(faulting).and_then(|t| t["frames"].as_array()) {
        out.push_str("\n    Absturzstelle:");
        for f in frames.iter().take(12) {
            let image = f["imageIndex"]
                .as_u64()
                .and_then(|i| images?.get(i as usize))
                .and_then(|im| im["name"].as_str())
                .unwrap_or("?");
            let symbol = f["symbol"].as_str().unwrap_or("(ohne Symbol, z. B. JIT-Code)");
            out.push_str(&format!("\n      {image}  {symbol}"));
        }
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summarizes_only_own_reports() {
        let report = concat!(
            "{\"app_name\":\"com.apple.WebKit.WebContent\"}\n",
            "{\"procName\":\"com.apple.WebKit.WebContent\",\"responsibleProc\":\"synth-studio\",",
            "\"captureTime\":\"2026-12-02 11:41:13\",\"procLaunch\":\"2026-12-02 09:36:30\",",
            "\"exception\":{\"type\":\"EXC_BREAKPOINT\",\"signal\":\"SIGKILL\"},\"faultingThread\":0,",
            "\"usedImages\":[{\"name\":\"JavaScriptCore\"}],",
            "\"threads\":[{\"frames\":[{\"imageIndex\":0,\"symbol\":\"WTFCrashWithInfoImpl\"},{\"imageIndex\":9}]}]}"
        );
        let summary = summarize_report(report, "synth-studio", "de.example").unwrap();
        assert!(summary.contains("EXC_BREAKPOINT"));
        assert!(summary.contains("JavaScriptCore  WTFCrashWithInfoImpl"));
        assert!(summary.contains("?  (ohne Symbol"));
        assert!(summarize_report(report, "other", "de.other").is_none());
    }

    #[test]
    fn clip_keeps_char_boundaries() {
        assert_eq!(clip("äöü", 3), "ä");
        assert_eq!(clip("abc", 10), "abc");
    }

    #[test]
    fn timestamp_has_iso_shape() {
        let t = timestamp();
        assert_eq!(t.len(), 20);
        assert!(t.ends_with('Z'));
    }
}
