; NSIS installer hooks (bundle.windows.nsis.installerHooks).

!include nsDialogs.nsh

; Where the installer remembers which agent hooks the user ticked, so the
; uninstaller removes only those and a reinstall shows them ticked again.
!define PW_HOOK_KEY "Software\PasteWarden\Installer"

; Optional page after the installation: install the agent hooks
; (docs/integrations/agent-hooks.md) with the bundled `paste-warden` command
; line (tauri.release.conf.json externalBin). AI features are opt-in, so both
; boxes start unticked unless an earlier install ticked them. Skipped in
; passive (/P) and silent (/S) mode.
;
; NSIS_HOOK_PREFINISHPAGE exists from tauri-cli 2.13.0 (release.yml pins it);
; with an older CLI the page is simply absent.
!macro NSIS_HOOK_PREFINISHPAGE
  Var PwHookClaude
  Var PwHookOpencode

  Page custom PwAgentHookPage PwAgentHookPageLeave

  Function PwAgentHookPage
    ${If} $PassiveMode = 1
      Abort
    ${EndIf}
    ${IfNot} ${FileExists} "$INSTDIR\paste-warden.exe"
      Abort
    ${EndIf}
    !insertmacro MUI_HEADER_TEXT "AI agent protection (optional)" "Block malicious commands before an AI coding agent runs them."
    nsDialogs::Create 1018
    Pop $0
    ${If} $0 == error
      Abort
    ${EndIf}
    ${NSD_CreateLabel} 0 0 100% 48u "PasteWarden can check every command, file write and tool call an AI coding agent makes, and block malicious ones before they run. Tick an agent to add PasteWarden's hook to its user settings (a backup of the settings file is kept). To remove it later, run: paste-warden hook uninstall <agent>, or uninstall PasteWarden."
    Pop $0
    ${NSD_CreateCheckbox} 0 56u 100% 12u "Claude Code"
    Pop $PwHookClaude
    ReadRegDWORD $1 HKCU "${PW_HOOK_KEY}" "ClaudeCodeHook"
    ${If} $1 = 1
      ${NSD_Check} $PwHookClaude
    ${EndIf}
    ${NSD_CreateCheckbox} 0 72u 100% 12u "opencode"
    Pop $PwHookOpencode
    ReadRegDWORD $1 HKCU "${PW_HOOK_KEY}" "OpencodeHook"
    ${If} $1 = 1
      ${NSD_Check} $PwHookOpencode
    ${EndIf}
    nsDialogs::Show
  FunctionEnd

  Function PwAgentHookPageLeave
    ${NSD_GetState} $PwHookClaude $0
    ${If} $0 = ${BST_CHECKED}
      !insertmacro PW_INSTALL_HOOK "claude-code" "ClaudeCodeHook" "Claude Code"
    ${EndIf}
    ${NSD_GetState} $PwHookOpencode $0
    ${If} $0 = ${BST_CHECKED}
      !insertmacro PW_INSTALL_HOOK "opencode" "OpencodeHook" "opencode"
    ${EndIf}
  FunctionEnd
!macroend

; Runs `paste-warden hook install <agent>` (user scope, no console window) and
; records it; on failure tells the user how to retry instead of failing the
; installation, which has already succeeded.
!macro PW_INSTALL_HOOK AGENT VALUE LABEL
  nsExec::Exec '"$INSTDIR\paste-warden.exe" hook install ${AGENT}'
  Pop $1
  ${If} $1 == 0
    WriteRegDWORD HKCU "${PW_HOOK_KEY}" "${VALUE}" 1
  ${Else}
    MessageBox MB_OK|MB_ICONEXCLAMATION "PasteWarden could not add its hook to ${LABEL} (exit code $1). The rest of the installation is fine. To try again, run in a terminal:$\r$\n$\r$\n$\"$INSTDIR\paste-warden.exe$\" hook install ${AGENT}"
  ${EndIf}
!macroend

; Removes the hooks this installer added, while paste-warden.exe still exists
; (a hook left pointing to a deleted program makes every agent tool call
; report a hook error).
!macro PW_UNINSTALL_HOOK AGENT VALUE
  ReadRegDWORD $1 HKCU "${PW_HOOK_KEY}" "${VALUE}"
  ${If} $1 = 1
    nsExec::Exec '"$INSTDIR\paste-warden.exe" hook uninstall ${AGENT}'
    Pop $1
    DeleteRegValue HKCU "${PW_HOOK_KEY}" "${VALUE}"
  ${EndIf}
!macroend

; Uninstall removes the native messaging registration the app wrote for the
; current user: four HKCU keys and the manifests (docs/plan/phase-4.md §4.3),
; and the agent hooks the installer added. An update also runs the old
; uninstaller; skip it then, since the new version registers again when it
; starts and installs to the same path, so the hooks stay valid.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --unregister-nmh'
    !insertmacro PW_UNINSTALL_HOOK "claude-code" "ClaudeCodeHook"
    !insertmacro PW_UNINSTALL_HOOK "opencode" "OpencodeHook"
    DeleteRegKey /ifempty HKCU "${PW_HOOK_KEY}"
    DeleteRegKey /ifempty HKCU "Software\PasteWarden"
  ${EndIf}
!macroend
