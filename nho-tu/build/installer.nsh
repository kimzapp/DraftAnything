!macro customUnInstall
  ; Upgrades also run this uninstaller (--updated); keep the startup entry in that case.
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "vn.nhotu.app"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "vn.nhotu.app"
  ${endIf}
!macroend
