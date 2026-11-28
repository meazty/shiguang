#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]



use std::fs::File;
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

struct ServerProcess(Mutex<Option<Child>>);

fn free_port() -> u16 {
    let listener = TcpListener::bind(("127.0.0.1", 0)).expect("bind free port");
    let port = listener.local_addr().expect("local addr").port();
    drop(listener);
    port
}

fn wait_for_server(port: u16, child: &mut Child) {
    for _ in 0..120 {
        if let Ok(status) = child.try_wait() {
            if status.is_some() {
                panic!("local server exited before becoming ready");
            }
        }
        if TcpStream::connect(("127.0.0.1", port)).is_ok() {
            return;
        }
        thread::sleep(Duration::from_millis(250));
    }
    panic!("local server startup timed out");
}

fn start_server(app: &tauri::AppHandle) -> (Child, u16) {
    let resource_dir = app.path().resource_dir().expect("resource dir");
    let app_dir = resource_dir.join("app");
    let node = resource_dir.join("node.exe");
    let local_app_data = std::env::var("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    let data_dir = local_app_data.join("Shiguang");
    let webview_dir = data_dir.join("WebView2");
    let _ = std::fs::create_dir_all(&data_dir);
    std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", &webview_dir);

    let port = free_port();

    let mut command = Command::new(&node);
    command
        .arg(app_dir.join("server.js"))
        .current_dir(&app_dir)
        .env("PORT", port.to_string())
        .env("HOSTNAME", "127.0.0.1")
        .env("NODE_ENV", "production")
        .env("NEXT_TELEMETRY_DISABLED", "1")
        .env("SHIGUANG_DB", data_dir.join("shiguang.db"))
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    command.creation_flags(0x08000000);

    let child = command.spawn().expect("start node server");
    (child, port)
}

fn main() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let (mut child, port) = start_server(app.handle());
            wait_for_server(port, &mut child);
            app.manage(ServerProcess(Mutex::new(Some(child))));

            let url = format!("http://127.0.0.1:{port}");
            WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External(url.parse().expect("server url")),
            )
            .title("拾光")
            .inner_size(1440.0, 900.0)
            .min_inner_size(1080.0, 720.0)
            .maximized(true)
            .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            if let Some(state) = app_handle.try_state::<ServerProcess>() {
                if let Ok(mut guard) = state.0.lock() {
                    if let Some(mut child) = guard.take() {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                }
            }
        }
    });
}
