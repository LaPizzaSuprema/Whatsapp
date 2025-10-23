use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_shell::{process::CommandChild, ShellExt};

#[derive(Debug, Serialize, Deserialize, Clone)]
struct IPCCommand {
    id: String,
    method: String,
    params: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct IPCResponse {
    id: Option<String>,
    result: Option<serde_json::Value>,
    success: bool,
    error: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
struct IPCEvent {
    #[serde(rename = "type")]
    event_type: String,
    event: String,
    data: serde_json::Value,
}

// State to hold the sidecar process
struct SidecarState {
    child: Arc<Mutex<Option<CommandChild>>>,
}

#[tauri::command]
async fn initialize_whatsapp(
    state: State<'_, SidecarState>,
    app: AppHandle,
    phone_number: Option<String>,
) -> Result<String, String> {
    let command_id = uuid::Uuid::new_v4().to_string();

    // Check if sidecar is already running
    let mut child_lock = state.child.lock().unwrap();
    if child_lock.is_some() {
        return Err("Sidecar already running".to_string());
    }

    // Spawn the sidecar
    // In development, use node directly. In production, use the packaged binary
    #[cfg(debug_assertions)]
    let sidecar_command = app.shell()
        .command("node")
        .args(&["../src-node/index.js"]);

    #[cfg(not(debug_assertions))]
    let sidecar_command = app.shell().sidecar("whatsapp-backend")
        .map_err(|e| format!("Failed to create sidecar command: {}", e))?;

    let (mut rx, mut child) = sidecar_command
        .spawn()
        .map_err(|e| format!("Failed to spawn sidecar: {}", e))?;

    // Send initialize command
    let command = IPCCommand {
        id: command_id.clone(),
        method: "initialize".to_string(),
        params: serde_json::json!({
            "phoneNumber": phone_number
        }),
    };

    let command_json = serde_json::to_string(&command)
        .map_err(|e| format!("Failed to serialize command: {}", e))?;

    let command_with_newline = format!("{}\n", command_json);
    child.write(command_with_newline.as_bytes())
        .map_err(|e| format!("Failed to write to sidecar: {}", e))?;

    // Store child process
    *child_lock = Some(child);
    drop(child_lock);

    // Spawn task to handle stdout events
    let app_clone = app.clone();
    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            if let tauri_plugin_shell::process::CommandEvent::Stdout(line) = event {
                let line_str = String::from_utf8_lossy(&line);

                // Try to parse as event or response
                if let Ok(ipc_event) = serde_json::from_str::<IPCEvent>(&line_str) {
                    if ipc_event.event_type == "event" {
                        // Emit event to frontend
                        let event_name = format!("whatsapp:{}", ipc_event.event);
                        let _ = app_clone.emit(&event_name, ipc_event.data);
                    }
                } else if let Ok(_response) = serde_json::from_str::<IPCResponse>(&line_str) {
                    // Responses are handled per-command, we can log them here if needed
                    println!("Received response: {}", line_str);
                }
            } else if let tauri_plugin_shell::process::CommandEvent::Stderr(line) = event {
                eprintln!("[Sidecar] {}", String::from_utf8_lossy(&line));
            }
        }
    });

    Ok("WhatsApp sidecar initialized".to_string())
}

#[tauri::command]
async fn send_whatsapp_message(
    state: State<'_, SidecarState>,
    to: String,
    text: String,
) -> Result<String, String> {
    let command_id = uuid::Uuid::new_v4().to_string();

    let params = serde_json::json!({
        "to": to,
        "text": text,
    });

    send_command(&state, "sendMessage", params, &command_id)?;

    Ok("Message sent".to_string())
}

#[tauri::command]
async fn disconnect_whatsapp(state: State<'_, SidecarState>) -> Result<String, String> {
    let command_id = uuid::Uuid::new_v4().to_string();

    send_command(&state, "disconnect", serde_json::json!({}), &command_id)?;

    // Clean up process
    let mut child_lock = state.child.lock().unwrap();
    if let Some(mut child) = child_lock.take() {
        let _ = child.kill();
    }

    Ok("WhatsApp disconnected".to_string())
}

fn send_command(
    state: &State<SidecarState>,
    method: &str,
    params: serde_json::Value,
    id: &str,
) -> Result<(), String> {
    let command = IPCCommand {
        id: id.to_string(),
        method: method.to_string(),
        params,
    };

    let command_json = serde_json::to_string(&command)
        .map_err(|e| format!("Failed to serialize command: {}", e))?;

    let mut child_lock = state.child.lock().unwrap();
    if let Some(child) = child_lock.as_mut() {
        let command_with_newline = format!("{}\n", command_json);
        child.write(command_with_newline.as_bytes())
            .map_err(|e| format!("Failed to write to stdin: {}", e))?;
    } else {
        return Err("Sidecar not running".to_string());
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .manage(SidecarState {
            child: Arc::new(Mutex::new(None)),
        })
        .invoke_handler(tauri::generate_handler![
            initialize_whatsapp,
            send_whatsapp_message,
            disconnect_whatsapp,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
