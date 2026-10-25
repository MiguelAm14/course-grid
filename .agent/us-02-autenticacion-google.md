---
id: US-02
titulo: Autenticación segura con Google OAuth
epica: "Épica 1: Extracción de Datos y Autenticación"
epica_issue: 3
issue: 5
estado: Ready
url: https://github.com/MiguelAm14/course-grid/issues/5
sincronizado: 2026-10-25
---

# US-02 · Autenticación segura con Google OAuth

## Historia de usuario

> **Como** alumno, **quiero** iniciar sesión con mi cuenta de Google para
> acceder a mi perfil y guardar mis horarios sin necesidad de crear una
> contraseña nueva.

## Criterios de aceptación

- [ ] La pantalla de inicio debe tener un botón visible de "Iniciar sesión con Google"
- [ ] El sistema debe registrar automáticamente al usuario en la base de datos si es su primera visita
- [ ] Se debe devolver un token JWT válido después de la autenticación exitosa
- [ ] El usuario debe ser redireccionado a su perfil después de la autenticación
- [ ] El sistema debe almacenar de forma segura el ID de Google del usuario
- [ ] El usuario debe poder cerrar sesión correctamente

## Subtareas técnicas

- [ ] **US-02.1** Registrar la aplicación en Google Cloud Console y obtener Client ID y Client Secret
- [ ] **US-02.2** Configurar las URLs de redirección (http://localhost:3000/auth/google/callback para desarrollo)
- [ ] **US-02.3** Implementar passport-google-oauth20 en el módulo de autenticación de NestJS
- [ ] **US-02.4** Crear estrategia de autenticación con Google en NestJS
- [ ] **US-02.5** Implementar endpoint `/auth/google` para iniciar el flujo de autenticación
- [ ] **US-02.6** Implementar endpoint `/auth/google/callback` para manejar la respuesta de Google
- [ ] **US-02.7** Crear o actualizar registro de usuario en la base de datos tras autenticación exitosa
- [ ] **US-02.8** Generar y devolver token JWT tras autenticación exitosa
- [ ] **US-02.9** Proteger las rutas privadas del backend mediante Guards de autenticación JWT
- [ ] **US-02.10** Implementar endpoint `/auth/logout` para cerrar sesión

## Estructura de usuario esperada

```json
{
  "id": "uuid-unique-id",
  "googleId": "google-oauth-id",
  "nombre": "Juan Pérez",
  "email": "juan.perez@tec.edu.mx",
  "foto": "https://lh3.googleusercontent.com/...",
  "createdAt": "2026-09-26T10:30:00Z",
  "updatedAt": "2026-09-26T10:30:00Z",
  "materiasAprobadas": [],
  "horariosFavoritos": []
}
```

## Dependencias

- Depende de: Configuración de base de datos, Configuración de Google Cloud
- Es bloqueado por: ~~Historia 1 (requiere BD configurada)~~ (BD configurada en #13)
- Bloquea a: Historia 3, Historia 4, Historia 5, Historia 6 (todas requieren usuario autenticado)
