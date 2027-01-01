; Uninstalling deletes the trade site login too. An update runs the uninstaller as well: it is kept then.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    RMDir /r "$APPDATA\lootsmith\Partitions\trade"
    Delete "$APPDATA\lootsmith\trade-login"
  ${endIf}
!macroend
