@echo off
node "%~dp0..\packages\cli\bin\changji.js" %*
exit /b %errorlevel%
