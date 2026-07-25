@echo off
chcp 65001 >nul
setlocal
title 发布组件 - sk-image-waterfall

rem 切到脚本所在目录（即仓库根目录）
cd /d "%~dp0"

echo ========================================
echo    sk-image-waterfall 一键发布脚本
echo ========================================
echo.

rem ===== [1/6] 检查 registry，必须是官方源 =====
echo [1/6] 检查 registry ...
set REG=
for /f "delims=" %%i in ('npm config get registry') do set REG=%%i
echo        当前: %REG%
echo %REG% | findstr /c:"registry.npmjs.org" >nul
if errorlevel 1 (
    echo        不是官方源（镜像只读、无法发布），自动切换到官方源...
    call npm config set registry https://registry.npmjs.org
    if errorlevel 1 goto fail
    echo        已切换: https://registry.npmjs.org
) else (
    echo        OK，已是官方源。
)
echo.

rem ===== [2/6] 检查登录态，失效则自动唤起登录 =====
echo [2/6] 检查登录状态 ...
call npm whoami >nul 2>nul
if errorlevel 1 (
    echo        未登录或凭证已过期（npm 的 token 隔天常失效，属正常）。
    echo        即将执行 npm login：按提示回车打开浏览器，用[安全密钥]完成验证。
    echo.
    call npm login
    if errorlevel 1 goto fail
)
set NPMUSER=
for /f "delims=" %%i in ('npm whoami 2^>nul') do set NPMUSER=%%i
if not defined NPMUSER (
    echo        登录仍未生效，请重试。
    goto fail
)
echo        已登录: %NPMUSER%
echo.

rem ===== [3/6] 读取本地版本号，并检查线上是否已存在 =====
echo [3/6] 检查版本号 ...
set VER=
for /f "delims=" %%i in ('node -p "require('./package.json').version"') do set VER=%%i
if not defined VER (
    echo        读取 package.json 版本号失败。
    goto fail
)
echo        本地版本: %VER%
set EXISTS=
for /f "delims=" %%i in ('npm view sk-image-waterfall@%VER% version 2^>nul') do set EXISTS=%%i
if defined EXISTS (
    echo.
    echo [失败] 版本 %VER% 已经发布过，同版本不能重复发布！
    echo        请先升级版本号后再运行本脚本：
    echo          npm version patch   （修 bug）
    echo          npm version minor   （加功能）
    echo          npm version major   （不兼容变更）
    echo        升级后记得把 CHANGELOG.md 的[未发布]归档为新版本号。
    echo.
    pause
    exit /b 1
)
echo        线上无此版本，可以发布。
echo.

rem ===== [4/6] 发布演练，人工核对产物清单 =====
echo [4/6] 发布演练（核对将要发布的文件清单）...
echo ----------------------------------------
call npm pack --dry-run
echo ----------------------------------------
echo        正常应只有: LICENSE / README.md / package.json / miniprogram_dist/**
echo.
set OK=
set /p OK=确认发布 v%VER% 到 npm？(输入 Y 发布，其他任意键取消): 
if /i not "%OK%"=="Y" (
    echo 已取消发布。
    pause
    exit /b 0
)
echo.

rem ===== [5/6] 正式发布（浏览器安全密钥确认） =====
echo [5/6] 发布中...
echo ****************************************************
echo *  注意：出现 "Press ENTER to open in the browser"  *
echo *  时请按回车，并在浏览器里用[安全密钥]确认身份！     *
echo ****************************************************
echo.
call npm publish --access public
if errorlevel 1 goto fail
echo.

rem ===== [6/6] 发布后验证 =====
echo [6/6] 验证线上版本 ...
set ONLINE=
for /f "delims=" %%i in ('npm view sk-image-waterfall version 2^>nul') do set ONLINE=%%i
echo        线上最新版本: %ONLINE%
echo        正在打开包主页 ...
start "" "https://www.npmjs.com/package/sk-image-waterfall"
echo.
echo [成功] 发布完成！ sk-image-waterfall@%VER%
echo.

rem ===== 可选：切回淘宝镜像用于日常装包 =====
set BACK=
set /p BACK=是否把 registry 切回淘宝镜像（日常装包更快）？(Y/N): 
if /i "%BACK%"=="Y" (
    call npm config set registry https://registry.npmmirror.com
    echo 已切回淘宝镜像。注意：下次发布时本脚本会自动切回官方源。
)
echo.
pause
exit /b 0

:fail
echo.
echo [失败] 操作出错，请检查上方错误信息。
echo        常见原因: 网络不通 / 浏览器验证未完成 / 版本号冲突。
echo.
pause
exit /b 1
