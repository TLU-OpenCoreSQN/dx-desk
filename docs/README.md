# DX-Desk documentation

This directory holds the technical documents that go beyond the repository [README](../README.md): architecture,
detailed installation, operations, API specification and architecture decisions. The README only introduces the
project and shows the quick start with `make up`.

Documents marked *(vi)* are only available in Vietnamese. File names are Vietnamese without diacritics and are kept
unchanged so existing links keep working.

## Table of contents

1. [Main documents](#1-main-documents)
2. [Data and resources](#2-data-and-resources)
3. [Architecture decisions](#3-architecture-decisions)
4. [Releases](#4-releases)
5. [Archive](#5-archive)
6. [Conventions](#6-conventions)

## 1. Main documents

| File | Question it answers | Status |
|---|---|---|
| [kien-truc.md](kien-truc.md) | The three DX-OS layers, H-P-D-I mapping, Zero Trust, ticket flow and AI | W7 source version; awaiting independent review |
| [container-images.md](container-images.md) | Versioned GHCR images, exact-SHA CI gate, Agent packaging and runtime OIDC configuration | CI/source distribution |
| [cai-dat.md](cai-dat.md) | Installation/testing, Windows/Linux, troubleshooting | Updated through week 7 |
| [van-hanh.md](van-hanh.md) | Start/stop, configuration, workflows/realm, logs, backup/restore and acceptance | W7 source version; awaiting independent review |
| [huong-dan-su-dung.md](huong-dan-su-dung.md) | Tasks for Employee/Agent/Manager, devices, AI conversations and voice | W7 source version; awaiting a walkthrough by someone else |
| [api/contract.md](api/contract.md), [api/openapi.yaml](api/openapi.yaml) | Contract and OpenAPI for the endpoints | Updated through week 7 |
| [ra-soat-giay-phep.md](ra-soat-giay-phep.md) | Which libraries and services meet, fail or still need confirmation for open source (OSI) licensing | Current v1.0.0 inventory and resolved Core14/CVD distribution evidence |

Automation, outbox replay, seed and resource measurement commands are in
[README – Automation and queues](../README.md#72-automation-and-queues). The Wiki.js knowledge base is described in
[installation](cai-dat.md#18-wikijs-knowledge-base-w5-08); its source articles are in [wiki/](wiki/) *(vi)*.

## 2. Data and resources

| File | Content |
|---|---|
| [du-lieu.md](du-lieu.md) *(vi)* | Schema, RLS and data permissions; migrations after week 2 are recorded in the CHANGELOG |
| [data/README.md](data/README.md) *(vi)* | Data card for the synthetic data set and JSON-LD/DCAT catalogue |
| [tham-so-du-lieu-gia-lap.md](tham-so-du-lieu-gia-lap.md) *(vi)* | Assumed parameters for the synthetic data generator |
| [tai-nguyen.md](tai-nguyen.md) *(vi)* | Memory per service for the `full` and `demo-light` profiles (provisional figures) |

## 3. Architecture decisions

[adr/](adr/README.md) explains why the system is designed this way, which experiments were run and what they showed.

## 4. Releases

- [Changelog](../CHANGELOG.md).
- [v1.0.0 release checklist and evidence](phat-hanh-v1.0.0.md) *(vi)*.
- [Font-metric and ClamAV signature-data licensing](legal/data-licensing.md).
- Earlier releases: [v0.1.0](archive/phat-hanh-v0.1.0.md) *(vi)*, [v0.5.0](archive/phat-hanh-v0.5.0.md) *(vi)*.

## 5. Archive

[archive/](archive/README.md) keeps the team's working records from weeks 2–7 in Vietnamese: weekly plans, test
reports, review notes, decisions, demo scripts and UI proposals. They are history, not current instructions; when
they disagree with the main documents, the main documents win.

## 6. Conventions

- File names are Vietnamese without diacritics, joined with hyphens. Create a subdirectory only when there are many
  files of the same kind.
- Main documents are written in English; the Vietnamese README (`README.vi.md`), the Wiki articles in `wiki/` and
  the archive stay in Vietnamese.
- Plans, reports and other working notes that are not current instructions go into `archive/` once they are done.
- Diagrams are drawn with [Mermaid](https://mermaid.js.org/) inside the `.md` file so GitHub renders them and images
  need no separate license entry. If an image is unavoidable, add its path to `REUSE.toml`.
- YAML or code files in `docs/` start with the SPDX header so `reuse lint` passes.
- Changes to installation, operations or the API update the documentation in the same pull request as the code.
