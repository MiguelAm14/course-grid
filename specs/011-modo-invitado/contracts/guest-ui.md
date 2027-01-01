# Contract: guest UI

Covers FR-001, FR-007, FR-008, FR-008a, FR-012, FR-015 and FR-021. It follows the
approved mockups in memory `guest-mode-ui-mockups`, whose PNG files are in
`mockups/011-modo-invitado/`.

| Piece | Where | Behaviour |
| --- | --- | --- |
| «Continuar como invitado» | `pages/LoginPage.tsx` | Secondary button under «Iniciar sesión con Google». It calls `startGuest()`, which `POST`s `/auth/guest` and then loads the session. While waiting, the button is disabled. A `429` shows the red alert of mockup 03. No warning text (mockups 01 and 02). |
| `startGuest()` | `auth/AuthProvider.tsx` | Sets `user` from the response; `SessionRoot` then shows the career picker (spec 010). |
| `GuestNotice` | `components/GuestNotice.tsx` + `.css`, rendered by `AppLayout` at the top of the sheet | Shown when `user.isGuest`. Grey informative style. Text: «**Estás usando Course Grid como invitado.** Entra con Google para guardar lo que llevas en tu cuenta y verlo desde cualquier dispositivo.», a button «Entrar con Google» (link to `buildLoginUrl()`), and a close button («Cerrar aviso»). Closing it lasts until the next page load (mockups 04 and 05). |
| Guest account menu | `components/TopBar.tsx` | Generic person icon (no initials). Header «Invitado» / «Sin cuenta de Google». Then the «Carrera» section of spec 010, «Entrar con Google» and «Salir del modo invitado» in the danger colour, with no «Cerrar sesión» (mockup 06). It also works in `OnboardingLayout`. |
| `LeaveGuestDialog` | `components/LeaveGuestDialog.tsx` + `.css` | `BottomSheet` with `modal` from 640 px. Title «¿Salir del modo invitado?» and text «Si sales, se borra lo que hiciste como invitado: tu avance, tus materias y tus horarios guardados. Para conservarlo, entra con Google.». Buttons: «Cancelar», «Borrar y salir» (danger, calls `DELETE /auth/guest`, then the anonymous state) and «Entrar con Google» (primary). Errors keep the dialog open with an alert (mockup 07). |
| Merge toast | `auth/SessionRoot.tsx` | On `?auth=merged`: `showToast({ message: 'Agregamos lo que hiciste como invitado a tu cuenta.' })`, then the parameter is removed with `replace` (mockup 08). |
| Privacy | `pages/PrivacyPage.tsx` | New section «Modo invitado»: it stores the same data as an account but no name, email or photo; it is tied to that browser by a cookie; it is deleted at once when the student leaves guest mode, or after 15 days without use; signing in with Google keeps it. |

Wording rule (FR-008a): no screen except the privacy page mentions the 15 days
or losing information.
