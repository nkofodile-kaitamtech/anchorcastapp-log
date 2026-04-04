; SermonCast NSIS installer hooks
; Checks for NDI Runtime and offers to install it if missing

!macro customInstall
  ; Check if NDI Runtime is installed by looking for the runtime DLL
  ; NDI Runtime installs to C:\Program Files\NDI\NDI 6 Runtime\
  IfFileExists "$PROGRAMFILES64\NDI\NDI 6 Runtime\Processing.NDI.Lib.x64.dll" ndi_found ndi_missing

  ndi_missing:
    MessageBox MB_YESNO|MB_ICONQUESTION \
      "SermonCast uses NDI for professional video output to OBS, vMix, and Wirecast.$\n$\nThe free NDI Runtime is not installed on this computer.$\n$\nWould you like to download it now? (Recommended)$\n$\n(SermonCast works without it — NDI output will use MJPEG stream instead)" \
      IDNO ndi_skip

    ; Open the NDI Runtime download page
    ExecShell "open" "https://ndi.video/download/"
    MessageBox MB_OK|MB_ICONINFORMATION \
      "Download and install 'NDI Runtime' from the page that just opened.$\n$\nThen restart SermonCast to enable native NDI output."
    Goto ndi_skip

  ndi_found:
    ; NDI Runtime found — nothing to do

  ndi_skip:
!macroend

!macro customUnInstall
  ; Nothing special needed on uninstall
!macroend
