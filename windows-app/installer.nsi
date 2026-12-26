; Dipasang per pengguna, jadi tidak perlu kata sandi administrator.
Unicode true
!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh

!ifndef VERSION
  !error "Jalankan: makensis -DVERSION=1.0.0 installer.nsi"
!endif
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PERDANA"

Name "PERDANA"
OutFile "bin\PERDANA-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\PERDANA"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "KPU Kabupaten Sukabumi"
ManifestDPIAware true

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1057 "ProductName" "PERDANA"
VIAddVersionKey /LANG=1057 "CompanyName" "KPU Kabupaten Sukabumi"
VIAddVersionKey /LANG=1057 "FileDescription" "Pemasang PERDANA"
VIAddVersionKey /LANG=1057 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1057 "LegalCopyright" "KPU Kabupaten Sukabumi"

!define MUI_ICON "perdana.ico"
!define MUI_UNICON "perdana.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\PERDANA.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Indonesian"

!macro WaitUntilClosed un
Function ${un}WaitUntilClosed
  check:
    System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "PERDANA-KPU-Sukabumi") p .r0'
    ${If} $0 P<> 0
      System::Call 'kernel32::CloseHandle(p r0)'
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "PERDANA masih terbuka. Tutup dulu, lalu tekan Coba Lagi (Retry)." /SD IDCANCEL IDRETRY check
      SetErrorLevel 2
      Quit
    ${EndIf}
FunctionEnd
!macroend
!insertmacro WaitUntilClosed ""
!insertmacro WaitUntilClosed "un."

Function .onInit
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  ${If} $0 < 528040
    MessageBox MB_OK|MB_ICONSTOP "PERDANA membutuhkan Windows 10 versi 1903 atau yang lebih baru." /SD IDOK
    SetErrorLevel 3
    Quit
  ${EndIf}
  Call WaitUntilClosed
FunctionEnd

Function un.onInit
  Call un.WaitUntilClosed
FunctionEnd

Section
  SetOutPath "$INSTDIR"
  File /r "bin\Release\net48\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateShortcut "$SMPROGRAMS\PERDANA.lnk" "$INSTDIR\PERDANA.exe"
  CreateShortcut "$DESKTOP\PERDANA.lnk" "$INSTDIR\PERDANA.exe"

  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "PERDANA"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "Publisher" "KPU Kabupaten Sukabumi"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\PERDANA.exe"
  WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\PERDANA.lnk"
  Delete "$SMPROGRAMS\PERDANA.lnk"
  RMDir /r "$INSTDIR\runtimes"
  Delete "$INSTDIR\Microsoft.Web.WebView2.*.dll"
  Delete "$INSTDIR\PERDANA.exe"
  Delete "$INSTDIR\PERDANA.exe.config"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  ; Sesi masuk disimpan di sini. Data perjalanan dinas ada di server dan tidak terhapus.
  RMDir /r "$LOCALAPPDATA\PERDANA"
  DeleteRegKey HKCU "${UNINSTALL_KEY}"
SectionEnd
