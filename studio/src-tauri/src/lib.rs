mod crashlog;

use std::collections::HashMap;
use std::fs;
use std::io::{ErrorKind, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};

use serde::Serialize;
use tauri::async_runtime::JoinHandle;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};

const API_KEY_FILE: &str = "api_key";
/// Reihenfolge der Umgebungsvariablen, wenn keine Datei gespeichert ist.
const ENV_VARS: [&str; 2] = ["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN"];
const ANTHROPIC_ORIGIN: &str = "https://api.anthropic.com/";

fn api_key_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("App-Config-Verzeichnis nicht gefunden: {e}"))?;
    Ok(dir.join(API_KEY_FILE))
}

fn file_api_key(app: &AppHandle) -> Result<Option<String>, String> {
    let path = api_key_path(app)?;
    match fs::read_to_string(&path) {
        Ok(content) => {
            let key = content.trim();
            Ok((!key.is_empty()).then(|| key.to_string()))
        }
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("API-Key-Datei nicht lesbar: {e}")),
    }
}

fn env_api_key() -> Option<(String, &'static str)> {
    ENV_VARS.iter().find_map(|var| {
        std::env::var(var)
            .ok()
            .map(|k| k.trim().to_string())
            .filter(|k| !k.is_empty())
            .map(|k| (k, *var))
    })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct StoredCredential {
    value: String,
    /// "file" oder "env". Ein Wert aus der Umgebung lässt sich in der App nicht löschen.
    source: &'static str,
    env_var: Option<&'static str>,
}

/// API-Key oder Setup-Token, die Art erkennt die Oberfläche am Präfix.
#[tauri::command]
fn get_credential(app: AppHandle) -> Result<Option<StoredCredential>, String> {
    if let Some(value) = file_api_key(&app)? {
        return Ok(Some(StoredCredential { value, source: "file", env_var: None }));
    }
    Ok(env_api_key().map(|(value, var)| StoredCredential { value, source: "env", env_var: Some(var) }))
}

#[tauri::command]
fn set_api_key(app: AppHandle, key: String) -> Result<(), String> {
    let path = api_key_path(&app)?;
    let key = key.trim();

    if key.is_empty() {
        return match fs::remove_file(&path) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
            Err(e) => Err(format!("API-Key-Datei nicht löschbar: {e}")),
        };
    }

    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)
            .map_err(|e| format!("App-Config-Verzeichnis nicht anlegbar: {e}"))?;
    }

    let mut options = fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options
        .open(&path)
        .map_err(|e| format!("API-Key-Datei nicht schreibbar: {e}"))?;

    // mode() greift nur beim Anlegen; eine ältere Datei mit lockereren Rechten wird hier nachgezogen.
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        file.set_permissions(fs::Permissions::from_mode(0o600))
            .map_err(|e| format!("Rechte der API-Key-Datei nicht setzbar: {e}"))?;
    }

    file.write_all(key.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| format!("API-Key nicht speicherbar: {e}"))
}

#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum FetchEvent {
    Head { status: u16, headers: Vec<(String, String)> },
    Chunk { data: Vec<u8> },
    End,
    Error { message: String },
}

#[derive(Default)]
struct Fetches {
    running: Mutex<HashMap<u32, (u64, JoinHandle<()>)>>,
    next_gen: AtomicU64,
}

fn http_client() -> &'static reqwest::Client {
    static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
    CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .expect("HTTP-Client konnte nicht erstellt werden")
    })
}

async fn run_fetch(
    url: String,
    method: String,
    headers: Vec<(String, String)>,
    body: Option<String>,
    on_event: &Channel<FetchEvent>,
) -> Result<(), String> {
    let method = reqwest::Method::from_bytes(method.as_bytes()).map_err(|e| e.to_string())?;
    let mut req = http_client().request(method, &url);
    for (k, v) in headers {
        req = req.header(k, v);
    }
    if let Some(body) = body {
        req = req.body(body);
    }
    let mut res = req.send().await.map_err(|e| format!("Keine Verbindung zur Anthropic-API: {e}"))?;
    let headers = res
        .headers()
        .iter()
        .filter_map(|(k, v)| v.to_str().ok().map(|v| (k.to_string(), v.to_string())))
        .collect();
    let send = |ev: FetchEvent| on_event.send(ev).map_err(|e| e.to_string());
    send(FetchEvent::Head { status: res.status().as_u16(), headers })?;
    while let Some(chunk) = res.chunk().await.map_err(|e| format!("Verbindung abgebrochen: {e}"))? {
        send(FetchEvent::Chunk { data: chunk.to_vec() })?;
    }
    send(FetchEvent::End)
}

/// HTTP-Aufruf an die Anthropic-API außerhalb des Webviews (kein CORS), für das Setup-Token.
/// Antwortkopf und Body kommen als Ereignisse über `on_event`, so bleibt Streaming erhalten.
#[tauri::command]
fn anthropic_fetch(
    app: AppHandle,
    fetches: State<'_, Fetches>,
    id: u32,
    url: String,
    method: String,
    headers: Vec<(String, String)>,
    body: Option<String>,
    on_event: Channel<FetchEvent>,
) -> Result<(), String> {
    if !url.starts_with(ANTHROPIC_ORIGIN) {
        return Err(format!("Nur Aufrufe an {ANTHROPIC_ORIGIN} sind erlaubt."));
    }
    // Die Sperre gilt bis nach dem Eintragen, damit ein schnell fertiger Aufruf sich nicht vorher austrägt.
    let mut running = fetches.running.lock().map_err(|e| e.to_string())?;
    if let Some((_, prev)) = running.remove(&id) {
        prev.abort();
    }
    let gen = fetches.next_gen.fetch_add(1, Ordering::Relaxed);
    let handle = tauri::async_runtime::spawn(async move {
        if let Err(message) = run_fetch(url, method, headers, body, &on_event).await {
            crashlog::write("WARN", "fetch", &message);
            let _ = on_event.send(FetchEvent::Error { message });
        }
        if let Ok(mut running) = app.state::<Fetches>().running.lock() {
            if running.get(&id).is_some_and(|(g, _)| *g == gen) {
                running.remove(&id);
            }
        }
    });
    running.insert(id, (gen, handle));
    Ok(())
}

#[tauri::command]
fn anthropic_fetch_cancel(fetches: State<'_, Fetches>, id: u32) -> Result<(), String> {
    if let Some((_, handle)) = fetches.running.lock().map_err(|e| e.to_string())?.remove(&id) {
        handle.abort();
    }
    Ok(())
}

/// Fehler und Warnungen der Oberfläche ins Absturzprotokoll.
#[tauri::command]
fn log_event(level: String, message: String) {
    let level = match level.as_str() {
        "error" => "ERROR",
        "warn" => "WARN",
        _ => "INFO",
    };
    crashlog::write(level, "web", crashlog::clip(&message, 8_000));
}

/// Was die Oberfläche gerade tut, für die Spuren vor einem Absturz.
#[tauri::command]
fn log_breadcrumb(text: String) {
    crashlog::breadcrumb(crashlog::clip(&text, 500));
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CrashNotice {
    message: String,
    log_file: Option<String>,
}

#[tauri::command]
fn take_crash_notice() -> Option<CrashNotice> {
    crashlog::take_notice().map(|message| CrashNotice {
        message,
        log_file: crashlog::log_file().map(|p| p.display().to_string()),
    })
}

#[tauri::command]
fn reveal_logs() -> Result<(), String> {
    let file = crashlog::log_file().ok_or("Kein Log-Verzeichnis vorhanden.")?;
    tauri_plugin_opener::reveal_item_in_dir(file).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .setup(|app| {
            crashlog::init(app.handle());
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .manage(Fetches::default())
        // Recording needs the microphone. Pinned explicitly instead of relying on the runtime default;
        // macOS still asks once per app (TCC, NSMicrophoneUsageDescription). The camera is never needed.
        .on_permission_request(|_, kind| match kind {
            tauri::webview::PermissionKind::Microphone => tauri::webview::PermissionResponse::Allow,
            tauri::webview::PermissionKind::Camera => tauri::webview::PermissionResponse::Deny,
            _ => tauri::webview::PermissionResponse::Default,
        });
    #[cfg(any(target_os = "macos", target_os = "ios"))]
    let builder = builder.on_web_content_process_terminate(|webview| crashlog::web_content_terminated(webview));
    builder
        .invoke_handler(tauri::generate_handler![
            get_credential,
            set_api_key,
            anthropic_fetch,
            anthropic_fetch_cancel,
            log_event,
            log_breadcrumb,
            take_crash_notice,
            reveal_logs
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_, event| {
            if let tauri::RunEvent::Exit = event {
                crashlog::shutdown();
            }
        });
}
