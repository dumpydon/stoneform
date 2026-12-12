#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
dotnet publish hosted -c Release
npm --prefix frontend run build -- --mode hosted
mkdir -p frontend/dist/engine/_framework
cp hosted/main.js frontend/dist/engine/
framework=hosted/bin/Release/net8.0/publish/wwwroot/_framework
cp "$framework"/*.js "$framework"/*.json "$framework"/*.wasm frontend/dist/engine/_framework/
