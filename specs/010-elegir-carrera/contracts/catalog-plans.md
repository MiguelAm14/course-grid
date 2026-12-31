# Contract: `GET /api/catalog/plans`

FR-002. Public, no session. The shape is unchanged; this phase fixes its content
and order.

```ts
export interface CatalogPlanSummary {
  code: string;              // as the portal writes it, case-sensitive
  name: string | null;       // as the portal writes it («INGENIERIA QUIMICA»)
  subjects: number;
  activeOfferings: number;   // 0 → «Sin grupos aún» / no-groups notice
  lastSuccessAt: string | null;
}
```

**Content**

- Every known career: every `AcademicPlan`, including those without groups and
  those the portal stopped listing (FR-003).
- After the first refresh in production there are 11.

**Order**

- By `name` ascending, with `null` names last, ties broken by `code`
  ascending.
- With the portal's names this gives the portal's own order: Eléctrica,
  Electrónica, Energías Renovables, Gestión Empresarial, Semiconductores,
  Sistemas, Industrial, Mecánica, Mecatrónica, Química, Administración.
- The frontend shows the list in the order received (Principle II).

**Display** (frontend `lib/plan-names.ts`, presentation only)

| Portal name | Full name | Short name |
| --- | --- | --- |
| INGENIERIA ELECTRICA | Ingeniería Eléctrica | Eléctrica |
| INGENIERIA EN ENERGIAS RENOVABLES | Ingeniería en Energías Renovables | Energías Renovables |
| INGENIERIA EN SISTEMAS COMPUTACIONALES | Ingeniería en Sistemas Computacionales | Sistemas |
| LICENCIATURA EN ADMINISTRACION | Licenciatura en Administración | Administración |
| `null` (code `X`) | Carrera X | Carrera X |
