# Publicación en GitHub (pendiente de verificación)

El repositorio local ya está inicializado, con un commit y con `main` como rama. GitHub CLI está instalado en `C:\Program Files\GitHub CLI\gh.exe`, pero **no hay sesión iniciada**. Cuando verifiques la implementación, ejecuta desde esta carpeta:

```powershell
# 1) Autenticar GitHub CLI (una sola vez)
& 'C:\Program Files\GitHub CLI\gh.exe' auth login --web

# 2) Crear el repositorio remoto con el nombre acordado
& 'C:\Program Files\GitHub CLI\gh.exe' repo create top-learning-crm --source=. --remote=origin --push --public

# Si lo prefieres privado:
# & 'C:\Program Files\GitHub CLI\gh.exe' repo create top-learning-crm --source=. --remote=origin --push --private
```

Si ya creaste el repo vacío en GitHub y solo quieres subir el código:

```powershell
$git = 'C:\Users\Jaqueline\AppData\Local\Temp\opencode\PortableGit\cmd\git.exe'
& $git remote add origin https://github.com/<TU_USUARIO>/top-learning-crm.git
& $git push -u origin main
```

> Nota: `git` se instaló en modo portable dentro de `%TEMP%\opencode\PortableGit` porque el instalador del sistema solicitaba permisos de administrador. Si instalas Git for Windows de forma normal, puedes usar `git` directamente.

## Comprobaciones antes de publicar

```powershell
npm run typecheck
npm test
npm run build
```

Estado verificado en este equipo: typecheck OK, 10 tests OK, build OK (34 páginas + 43 rutas API), smoke test de login/inbox/webhook/worker OK.
