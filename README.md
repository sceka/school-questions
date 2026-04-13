# School Questions

Adaptive full-stack Next.js aplikacija za pripremu učenice 9. razreda za eksternu provjeru znanja u Crnoj Gori.

## Stack

- Next.js 16 + App Router
- TypeScript
- PostgreSQL
- Prisma ORM
- Tailwind CSS
- Custom credentials auth + role-based access

## Roles

- `STUDENT`
- `GUARDIAN`
- `CONTENT_ADMIN`
- `SUPER_ADMIN`

## Quick Start

1. Kopiraj `.env.example` u `.env`
2. Podesi `DATABASE_URL`
3. Generiši Prisma client:

```bash
npm run db:generate
```

4. Primijeni schemu:

```bash
npm run db:push
```

5. Seeduj bazu:

```bash
npm run db:seed
```

6. Pokreni app:

```bash
npm run dev
```

## Seed Accounts

- Student: `student@example.com` / `Student123!`
- Guardian: `guardian@example.com` / `Guardian123!`
- Admin: `admin@example.com` / `Admin123!`

## Useful Commands

```bash
npm run typecheck
npm run lint
npm run build
npm run import:dataset
```

## Import

Sample dataset se nalazi u `data/sample-dataset.json`.

CLI import:

```bash
npm run import:dataset data/sample-dataset.json
```

API import:

`POST /api/admin/imports`

## ICCG Archive

Za zvaničnu ICCG Grade IX arhivu sada postoji ugrađen toolchain koji:

- pronalazi ICCG `Testovi` WordPress arhivu
- izvlači sve PDF linkove iz zvaničnih objava
- skida PDF-ove u strukturu `ICCG/{subject}/{year}/{term}/...`
- računa SHA256, veličinu i osnovne PDF metapodatke
- izvlači tekst i gradi osnovni question dataset za dalje sređivanje

Komande:

```bash
npm run iccg:crawl
npm run iccg:process
npm run iccg:sync
```

Brzi probni prolaz:

```bash
npm run iccg:sync -- --limit 5
```

Podrazumijevani izlazi idu u `output/iccg/`:

- `manifest_raw.csv`
- `manifest_raw.json`
- `manifest_pdfs.csv`
- `manifest.json`
- `missing_files.csv`
- `questions.ndjson`
- `questions.csv`
- `archive/ICCG/...`

## Current Scope

- Daily practice engine skeleton
- Attempt tracking skeleton
- Unified explanation model
- Guardian dashboard query skeleton
- Weekly assessment skeleton
- Exam simulation skeleton
- Content import skeleton
- Future-ready task model za reading/writing/oral/revision taskove
