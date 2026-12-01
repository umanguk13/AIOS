# SR-005-R1 initial diagnostic evidence

Observed 2026-11-26 on Windows. The following is a sanitized excerpt of actual command output, not a complete transcript.

```text
node --version: v26.13.1 (exit 0)
npm --version: 11.5.2 (exit 0)
docker --version: Docker version 29.8.1, build 4a63305 (exit 0)
docker context show: desktop-linux (exit 0)
docker context ls: desktop-linux *; npipe:////./pipe/dockerDesktopLinuxEngine
docker compose version: Docker Compose version v5.5.1 (exit 0)
docker info: exit 1
failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine; check if the path is correct and if the daemon is running: open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.
docker ps -a: exit 1, same named-pipe error
docker network ls: exit 1, same named-pipe error
docker volume ls: exit 1, same named-pipe error
docker image ls: exit 1, same named-pipe error
docker system df: exit 1, same named-pipe error
Host logical processors: 8
Host total physical memory: 8115187712 bytes
```

`docker ps -a` was run with a format excluding command arguments. The Docker Desktop executable exists under the user-local `Programs\DockerDesktop` installation. No `Docker Desktop` or `com.docker.backend` process was returned by the process-name check. These observations do not establish why the engine is unavailable. The host memory figure is total physical memory, not available memory or Docker's allocation.
