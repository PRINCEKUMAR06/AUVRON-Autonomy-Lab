@echo off
setlocal
cd /d "%~dp0"

rem Start the local web server first, then open the application after it responds.
where py >nul 2>nul
if %errorlevel%==0 (
  start "AUVRON Local Server" /min cmd /k "py -3 -m http.server 8000 --bind 127.0.0.1"
  goto WAIT_FOR_SERVER
)

where python >nul 2>nul
if %errorlevel%==0 (
  start "AUVRON Local Server" /min cmd /k "python -m http.server 8000 --bind 127.0.0.1"
  goto WAIT_FOR_SERVER
)

echo Python 3 was not found.
echo Install Python 3, then run this file again.
pause
exit /b 1

:WAIT_FOR_SERVER
for /L %%i in (1,1,20) do (
  powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8000/' -TimeoutSec 1; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>nul
  if not errorlevel 1 goto OPEN_APP
  timeout /t 1 /nobreak >nul
)

echo AUVRON server did not respond on port 8000.
echo Check whether another program is using that port.
pause
exit /b 1

:OPEN_APP
start "" "http://127.0.0.1:8000/"
echo AUVRON is running at http://127.0.0.1:8000/
echo Keep the AUVRON Local Server window open while using the app.
echo You may close this window.
pause
endlocal
