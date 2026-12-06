#!/bin/bash
# Launch the portable Junie CLI from AI共用工具 (installed by _安装脚本/安装-junie.sh)
exec "$HOME/Desktop/AI共用工具/junie/junie.app/Contents/MacOS/junie" --skip-update-check "$@"
