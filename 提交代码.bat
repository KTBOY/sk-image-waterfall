@echo off
chcp 65001 >nul
setlocal
title 提交代码 - sk-image-waterfall

rem 切到脚本所在目录（即仓库根目录）
cd /d "%~dp0"

echo ========================================
echo    sk-image-waterfall 一键提交脚本
echo ========================================
echo.

rem 统计改动条数，无改动直接退出
set CNT=0
for /f %%i in ('git status --porcelain ^| find /c /v ""') do set CNT=%%i
if "%CNT%"=="0" (
    echo [提示] 没有检测到任何改动，无需提交。
    echo.
    pause
    exit /b 0
)

echo 检测到 %CNT% 处改动：
echo ----------------------------------------
git status -s
echo ----------------------------------------
echo.
echo [提醒] 提交前请确认 CHANGELOG.md 已更新本次改动！
echo.

set MSG=
set /p MSG=请输入提交说明（直接回车 = "chore: 更新组件"）: 
if "%MSG%"=="" set MSG=chore: 更新组件

echo.
echo [1/3] 暂存所有改动 git add -A ...
git add -A
if errorlevel 1 goto fail

echo [2/3] 提交 git commit ...
git commit -m "%MSG%"
if errorlevel 1 goto fail

echo [3/3] 推送 git push origin main ...
git push origin main
if errorlevel 1 (
    echo.
    echo [警告] 推送失败（可能是网络/权限问题）。
    echo        代码已提交到本地，稍后可手动执行: git push origin main
    echo.
    pause
    exit /b 1
)

echo.
echo [成功] 提交并推送完成！最近 3 条提交：
echo ----------------------------------------
git log --oneline -3
echo ----------------------------------------
echo.
pause
exit /b 0

:fail
echo.
echo [失败] 操作出错，请检查上方错误信息。
echo.
pause
exit /b 1
