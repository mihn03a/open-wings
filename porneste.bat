@echo off
rem Porneste jocul Aripi Libere: Romania pe http://localhost:8080
cd /d "%~dp0"
set PY=python
where python >nul 2>nul || set PY=py
echo Pornesc jocul... Lasa fereastra asta deschisa cat timp joci.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8080"
%PY% -m http.server 8080
echo.
echo Serverul s-a oprit. Daca vezi o eroare mai sus, trimite-mi-o.
pause
