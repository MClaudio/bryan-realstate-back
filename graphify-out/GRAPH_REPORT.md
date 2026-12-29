# Graph Report - backend  (2026-12-29)

## Corpus Check
- 410 files · ~203,007 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3264 nodes · 7646 edges · 229 communities (160 shown, 69 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 32 edges (avg confidence: 0.75)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `131a26a5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- property-alerts.service.ts
- sale-processes.service.ts
- ProfilesService
- PrismaService
- leads.service.ts
- CreateProcessDto
- agent-tools.controller.ts
- sync-contacts.service.ts
- evolution.processor.ts
- upload-policy.ts
- permissions.guard.ts
- client-criteria.service.ts
- app.module.ts
- OpenAiUsageService
- criteria-parser.ts
- reply-validator.ts
- CaptureCoreService
- agent-calendar.service.ts
- blacklist.controller.ts
- SyncContactsService
- PropertyInterestsController
- property-description-ai.service.ts
- agent-tools.service.ts
- EvolutionApiService
- appointment-reminders.service.ts
- chatwoot.processor.ts
- shared-post.service.ts
- property-checklist.service.ts
- RecommendationsService
- N8nClientService
- Post
- AgentToolsService
- appointment-advisor-notices.service.ts
- contact-ai-parser.service.ts
- comment.processor.ts
- match-engine.service.ts
- match-rules.ts
- users.controller.ts
- reply-auditor-ai.service.ts
- recommendations.module.ts
- FilesService
- PropertiesController
- compilerOptions
- Deploy sin build en la VPS: GitHub Actions + GHCR + EasyPanel
- devDependencies
- agent-dispatch.service.ts
- auth.module.ts
- GoogleAuthService
- NotificationsController
- advisor-calendar-tool.service.ts
- UpdateAgentSettingsDto
- property-proposal.service.ts
- RequirePermission
- clients.service.ts
- lead-capture.module.ts
- lead-followups.service.ts
- UsersController
- reply-audit.service.ts
- .send
- social-posts.controller.ts
- auth.service.ts
- ClientsService
- keyword-matcher.service.ts
- properties.service.ts
- RecommendationNotifierService
- AgentSettingsController
- .uploadFile
- internal-auth.guard.ts
- appointments.service.ts
- AppointmentsController
- SocialPostsController
- Quick Reference
- Prisma Database Setup
- GoogleCalendarService
- place-search.ts
- ClientsController
- ConfigurationsService
- DashboardService
- .handle
- lead-capture-internal.controller.ts
- PropertiesService
- SocialPostsService
- Quick Reference
- Prisma Database Setup
- package.json
- PropertyDescriptionAiService
- whatsapp-lines.controller.ts
- WhatsappLinesController
- UpdateAppointmentDto
- lead-reports.service.ts
- CreatePropertyDto
- UpdatePropertyDto
- recommendation-battery.spec.ts
- package.json
- MongoDB Setup
- property-interests.controller.ts
- eval-reply-auditor.ts
- AdvisorToolsController
- advisor-tools.controller.ts
- configurations.controller.ts
- InboundQueueService
- PropertyAlertsController
- MongoDB Setup
- build-agents.ts
- MySQL Setup
- jest
- scripts
- GoogleContactsService
- alert-replies.service.ts
- build-agents.ts
- MySQL Setup
- Sections
- PostgreSQL Setup
- Prisma Postgres Setup
- SQLite Setup
- human-queue.ts
- samplingParams
- AuthController
- AuthService
- internal.controller.ts
- OutreachRepliesService
- Sections
- PostgreSQL Setup
- Prisma Postgres Setup
- SQLite Setup
- SQL Server Setup
- dependencies
- EmailService
- LeadFollowupsService
- UsersService
- SQL Server Setup
- CockroachDB Setup
- README.md
- ClientCriteriaAiService
- .update
- CockroachDB Setup
- client-criteria-ai.service.ts
- ReplyAuditorAiService
- leads.service.spec.ts
- IntegrationsController
- @aws-sdk/s3-request-presigner
- jest
- PushSubscribeDto
- NestJS Best Practices
- SendAlertDto
- exclude
- @nestjs/cli
- env.validation.ts
- RecommendationsQueueService
- NestJS Best Practices
- 1. Architecture
- 2. Dependency Injection
- Prisma Client Setup
- package.json
- maps-url.ts
- 1. Architecture
- 2. Dependency Injection
- Prisma Client Setup
- compilerOptions
- 4. Security
- nest-cli.json
- supertest
- google-auth.module.ts
- ts-node
- 4. Security
- NestJS Best Practices
- google-auth.module.ts
- .resolve
- @types/passport-jwt
- isFallbackMessage
- SaveBalanceDto
- appointment-reminders.service.spec.ts
- RedisLifecycle
- lead-followups.service.spec.ts
- agent-media.controller.spec.ts
- appointment-advisor-notices.service.spec.ts
- N8nModule
- ProfilesModule
- social-posts.module.ts
- bcrypt
- eslint
- update-auth.dto.ts
- update-file.dto.ts
- GoogleAuthCodeDto
- appointment-advisor-notices.service.spec.ts
- social-posts.module.ts
- @aws-sdk/s3-request-presigner
- google-calendar.service.ts
- RangeQuery
- RedisModule
- @aws-sdk/lib-storage
- bullmq
- class-transformer
- eslint-plugin-prettier
- globals
- googleapis
- ioredis
- libphonenumber-js
- @nestjs/common
- @nestjs/config
- @nestjs/mapped-types
- @nestjs/platform-socket.io
- @nestjs/schedule
- @nestjs/testing
- @nestjs/throttler
- nodemailer
- openai
- passport
- pdfkit
- pg
- @prisma/adapter-pg
- rxjs
- sharp
- socket.io
- @types/multer
- @types/nodemailer
- @types/uuid
- ts-jest
- @types/jest
- typescript-eslint
- auth.entity.ts
- client.entity.ts
- configuration.entity.ts
- file.entity.ts
- property.entity.ts
- user.entity.ts

## God Nodes (most connected - your core abstractions)
1. `PrismaService` - 146 edges
2. `RequirePermission()` - 142 edges
3. `Post` - 70 edges
4. `Req` - 55 edges
5. `CaptureCoreService` - 51 edges
6. `ConversationClaims` - 38 edges
7. `AgentToolsService` - 35 edges
8. `toE164()` - 34 edges
9. `FilesService` - 33 edges
10. `PermissionsGuard` - 32 edges

## Surprising Connections (you probably didn't know these)
- `setup()` --indirect_call--> `row()`  [INFERRED]
  src/google-calendar/appointment-google-sync.service.spec.ts → scripts/eval-agent-place.ts
- `searchByPlace()` --indirect_call--> `row()`  [INFERRED]
  src/agent/place-search.ts → scripts/eval-agent-place.ts
- `main()` --calls--> `safeHandoffReply()`  [EXTRACTED]
  scripts/eval-reply-auditor.ts → src/agent/reply-audit.service.ts
- `main()` --calls--> `detectHints()`  [EXTRACTED]
  scripts/eval-reply-auditor.ts → src/agent/reply-validator.ts
- `main()` --calls--> `flattenFacts()`  [EXTRACTED]
  scripts/eval-reply-auditor.ts → src/agent/reply-validator.ts

## Import Cycles
- None detected.

## Communities (229 total, 69 thin omitted)

### Community 0 - "property-alerts.service.ts"
Cohesion: 0.08
Nodes (23): ALERT_BUTTONS, AlertFacts, buildAlertFacts(), factsHash(), fallbackAlertText(), m2(), renderAlertPreview(), toTemplateVariable() (+15 more)

### Community 1 - "sale-processes.service.ts"
Cohesion: 0.24
Nodes (7): SaleProcessesController, Body, Controller, Get, Param, Patch, UseGuards

### Community 2 - "ProfilesService"
Cohesion: 0.07
Nodes (26): CreateProfileDto, IsBoolean, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, UpdateProfileDto (+18 more)

### Community 3 - "PrismaService"
Cohesion: 0.09
Nodes (24): DEBOUNCE_MS, AddMessageInput, EnsureLeadInput, PauseReason, STAGE_LABEL, UpsertIdentityInput, chatwootBotPaused(), STATUS (+16 more)

### Community 4 - "leads.service.ts"
Cohesion: 0.07
Nodes (31): Header, ConvertLeadDto, ListLeadsQuery, IsBoolean, IsEmail, IsEnum, IsIn, IsInt (+23 more)

### Community 5 - "CreateProcessDto"
Cohesion: 0.08
Nodes (26): CreateProcessDto, ExpenseDto, IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString (+18 more)

### Community 6 - "agent-tools.controller.ts"
Cohesion: 0.14
Nodes (43): IsDefined, req, PROFILE_FIELDS, AgentBaseDto, AlertsPreferenceDto, AvailabilityDto, BookAppointmentDto, CallRequestDto (+35 more)

### Community 7 - "sync-contacts.service.ts"
Cohesion: 0.09
Nodes (25): ParsedContact, RawContactInput, GoogleContactSelectionDto, IsArray, IsOptional, IsString, GoogleToDbSyncDto, IsArray (+17 more)

### Community 8 - "evolution.processor.ts"
Cohesion: 0.22
Nodes (7): fmt(), norm(), OutreachRepliesService, OutreachReplyKind, lead, makeWorld(), Injectable

### Community 9 - "upload-policy.ts"
Cohesion: 0.08
Nodes (24): ConnectedSocket, AppModule, Module, allowedOrigins(), corsOrigin(), isOriginAllowed(), prod, ALLOWED_EXTENSIONS (+16 more)

### Community 10 - "permissions.guard.ts"
Cohesion: 0.19
Nodes (13): JwtAuthGuard, Injectable, tmpDir, AuthReq, AuthenticatedRequest, PermissionsGuard, Injectable, PermissionAction (+5 more)

### Community 11 - "client-criteria.service.ts"
Cohesion: 0.13
Nodes (23): ClientCriteriaService, ClientSource, criteriaHashOf(), ExtractionSummary, FEATURES, INTENTS, mergeAiCriteria(), PROPERTY_TYPES (+15 more)

### Community 12 - "app.module.ts"
Cohesion: 0.11
Nodes (25): AuthModule, Module, TokensModule, Module, BlacklistModule, Module, ConfigurationsModule, Module (+17 more)

### Community 13 - "OpenAiUsageService"
Cohesion: 0.11
Nodes (15): AiController, Body, Controller, Get, Put, Query, UseGuards, costsErrorMessage() (+7 more)

### Community 14 - "criteria-parser.ts"
Cohesion: 0.14
Nodes (30): expandAreaThousands(), HOUSE, LAND, MoneyHit, parseArea(), parseClientCriteria(), parseFeatures(), parseIntent() (+22 more)

### Community 15 - "reply-validator.ts"
Cohesion: 0.12
Nodes (29): AgentIntent, ALLOWED_INTENTS, BOOKING_CLAIMS, BOOKING_INTENTS, bookingIntent(), claimsBooking(), CODE_PATTERNS, CODE_TOKEN (+21 more)

### Community 16 - "CaptureCoreService"
Cohesion: 0.08
Nodes (33): HeartbeatDto, InboundCommentDto, InboundEventDto, IsIn, IsISO8601, IsObject, IsOptional, IsString (+25 more)

### Community 17 - "agent-calendar.service.ts"
Cohesion: 0.19
Nodes (15): AgentCalendarService, blockedByClient(), Busy, clashes(), ClientPrefs, ecParts(), ecToUtc(), fmt() (+7 more)

### Community 18 - "blacklist.controller.ts"
Cohesion: 0.12
Nodes (15): BlacklistController, Body, Controller, Delete, Get, Param, Patch, UseGuards (+7 more)

### Community 19 - "SyncContactsService"
Cohesion: 0.08
Nodes (8): SyncContactsController, Body, Controller, Delete, Get, Query, UseGuards, GooglePreviewResponse

### Community 20 - "PropertyInterestsController"
Cohesion: 0.08
Nodes (23): IsDateString, CreatePropertyInterestDto, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, UpdatePropertyInterestDto (+15 more)

### Community 21 - "property-description-ai.service.ts"
Cohesion: 0.16
Nodes (20): PROPERTY_DESCRIPTION_SCHEMA, PROPERTY_DESCRIPTION_SYSTEM_PROMPT, PropertyDescriptions, PropertyDescriptionSource, SPELLED_NUMBERS, cleanText(), ENUM_LABELS, NumberLike (+12 more)

### Community 22 - "agent-tools.service.ts"
Cohesion: 0.13
Nodes (25): percentLabel(), PropertySearchResult, PublicProperty, SaveLeadDataInput, SIMILAR_TYPES, claims, UNAVAILABLE_PROPERTY, appendAssistantNote() (+17 more)

### Community 23 - "EvolutionApiService"
Cohesion: 0.06
Nodes (26): IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Matches (+18 more)

### Community 24 - "appointment-reminders.service.ts"
Cohesion: 0.14
Nodes (21): DAYS, FOLLOWUP_BUTTONS, greetingForHour(), interestLabel(), local(), MONTHS, PropertyLabelInput, REMINDER_BUTTONS (+13 more)

### Community 25 - "chatwoot.processor.ts"
Cohesion: 0.25
Nodes (4): build(), ChatwootProcessor, Injectable, ChatwootEventData

### Community 26 - "shared-post.service.ts"
Cohesion: 0.17
Nodes (18): Candidate, Match, RecentPost, SHARE_TYPES, SharedPost, SharedPostInput, sharedPostNote(), SharedPostService (+10 more)

### Community 27 - "property-checklist.service.ts"
Cohesion: 0.10
Nodes (18): CHECKLIST_ITEMS, ChecklistItemDefinition, isValidItem(), IsBoolean, IsEnum, IsNotEmpty, IsString, UpdateChecklistItemDto (+10 more)

### Community 28 - "RecommendationsService"
Cohesion: 0.09
Nodes (18): RateMatchDto, IsEnum, IsOptional, IsString, MaxLength, ValidateIf, RecommendationsController, Body (+10 more)

### Community 29 - "N8nClientService"
Cohesion: 0.05
Nodes (33): Inject, PendingPhotos, IncomingImagesService, Media, PendingMessage, Injectable, notDeleted, GoogleConnectionState (+25 more)

### Community 30 - "Post"
Cohesion: 0.24
Nodes (13): latest(), LeadFacts, leadTask(), olderThan(), processMovedAt(), ProcessRow, sortTasks(), ago() (+5 more)

### Community 31 - "AgentToolsService"
Cohesion: 0.28
Nodes (4): AgentToolsService, Injectable, ConversationClaims, leadPhone()

### Community 32 - "appointment-advisor-notices.service.ts"
Cohesion: 0.07
Nodes (16): Inject, Inject, Optional, CaptureCoreService, CLOSED_STAGES, identity, Injectable, EvolutionProcessor (+8 more)

### Community 33 - "contact-ai-parser.service.ts"
Cohesion: 0.12
Nodes (9): ContactAiParserService, INTEREST_START_WORDS, RawAiOutput, joseInput, Inject, Injectable, buildContactParserSystemPrompt(), CONTACT_PARSER_SCHEMA (+1 more)

### Community 34 - "comment.processor.ts"
Cohesion: 0.14
Nodes (10): SocialPostsController, Body, Controller, Delete, Get, Param, Patch, Put (+2 more)

### Community 35 - "match-engine.service.ts"
Cohesion: 0.09
Nodes (21): row(), criteriaFromRow(), firstAreaInText(), clientMatchHash(), emptySummary(), MatchEngineService, minutesToCenterInText(), positive() (+13 more)

### Community 36 - "match-rules.ts"
Cohesion: 0.11
Nodes (23): FEATURE_PATTERNS, SERVICE_PATTERNS, USE_PATTERNS, ClientCriteriaData, ParseResult, PropertyMatchData, evaluateMatch(), LAND_TYPES (+15 more)

### Community 37 - "users.controller.ts"
Cohesion: 0.11
Nodes (19): ChangePasswordDto, IsNotEmpty, IsOptional, IsString, MinLength, CreateUserDto, IsEmail, IsEnum (+11 more)

### Community 38 - "reply-auditor-ai.service.ts"
Cohesion: 0.09
Nodes (12): AiConfig, make(), property, AUDIT_RULES, AUDIT_SCHEMA, AuditVerdict, HANDOFF_SCHEMA, HandoffMessageInput (+4 more)

### Community 39 - "recommendations.module.ts"
Cohesion: 0.08
Nodes (26): CreditInstitutionsController, req, Body, Controller, Delete, Get, Param, Patch (+18 more)

### Community 40 - "FilesService"
Cohesion: 0.13
Nodes (10): FilesService, parseIntegerMb(), parseIntegerMs(), Injectable, PublicFilesController, Controller, Get, Param (+2 more)

### Community 41 - "PropertiesController"
Cohesion: 0.18
Nodes (10): PropertiesController, Body, Controller, Delete, Get, Param, Patch, Query (+2 more)

### Community 42 - "compilerOptions"
Cohesion: 0.08
Nodes (23): compilerOptions, allowSyntheticDefaultImports, baseUrl, declaration, emitDecoratorMetadata, esModuleInterop, experimentalDecorators, forceConsistentCasingInFileNames (+15 more)

### Community 43 - "Deploy sin build en la VPS: GitHub Actions + GHCR + EasyPanel"
Cohesion: 0.20
Nodes (10): 1. Dockerfile multi-stage, 2. Workflow de GitHub Actions, 3. Configuración manual en EasyPanel (una sola vez por servicio), 4. Checklist de verificación, Arquitectura, Deploy sin build en la VPS: GitHub Actions + GHCR + EasyPanel, Detalles importantes, Problema que resuelve (+2 more)

### Community 44 - "devDependencies"
Cohesion: 0.09
Nodes (23): dotenv, eslint, @eslint/eslintrc, @eslint/js, @nestjs/schematics, devDependencies, dotenv, eslint (+15 more)

### Community 45 - "agent-dispatch.service.ts"
Cohesion: 0.22
Nodes (14): Msg, silencedMessageIds(), m(), splitPending(), captionOf(), clean(), collapseBotPhotos(), documentsOf() (+6 more)

### Community 47 - "GoogleAuthService"
Cohesion: 0.16
Nodes (4): GoogleAuthService, OAuth2Client, REQUIRED_GOOGLE_SCOPES, Injectable

### Community 48 - "NotificationsController"
Cohesion: 0.23
Nodes (13): computeProgress(), isStageComplete(), MANUAL_STAGES, newSaleProcessCreate, STAGE_FIELDS, STAGE_LABELS, STAGE_ORDER, stageHasData() (+5 more)

### Community 49 - "advisor-calendar-tool.service.ts"
Cohesion: 0.15
Nodes (20): addDays(), EC_LOCALE_OPTS, ecDayStartMs(), ecYmd(), hora(), ListCalendarInput, resolveTargetDay(), AdvisorCalendarToolService (+12 more)

### Community 50 - "UpdateAgentSettingsDto"
Cohesion: 0.15
Nodes (21): CompanyFaqDto, FAQ_TOPICS, REMINDER_LINES, ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn (+13 more)

### Community 51 - "property-proposal.service.ts"
Cohesion: 0.14
Nodes (13): area(), buildProposalPdf(), COLORS, mapLimit(), money(), parseServices(), PROPERTY_TYPE_LABELS, PropertyProposalService (+5 more)

### Community 52 - "RequirePermission"
Cohesion: 0.12
Nodes (12): SUPPORTED, HandoffNoteAiService, IMAGE_SCHEMA, ImageDescription, oneLine(), SUMMARY_SCHEMA, TranscriptLine, Inject (+4 more)

### Community 53 - "clients.service.ts"
Cohesion: 0.10
Nodes (31): CallResult, LeadRow, ContactPreferences, DAY_NAMES, DEFAULT_VISIT_HOURS, ecuadorWallClock(), isWithinSchedule(), toMinutes() (+23 more)

### Community 54 - "lead-capture.module.ts"
Cohesion: 0.16
Nodes (12): AgentToolsController, blockReasonKey(), Req, silentKey(), Body, Controller, HttpCode, UseGuards (+4 more)

### Community 55 - "lead-followups.service.ts"
Cohesion: 0.32
Nodes (7): AuthController, Body, Controller, Get, HttpCode, UseGuards, Throttle

### Community 56 - "UsersController"
Cohesion: 0.15
Nodes (8): Body, Controller, Delete, Get, Param, Patch, UseGuards, UsersController

### Community 57 - "reply-audit.service.ts"
Cohesion: 0.12
Nodes (15): allowedHosts(), BLOCK_REASONS, describeBlock(), HandoffContext, NO_ESCALATION, ReplyAuditOutcome, ReplyAuditService, RULE_NAMES (+7 more)

### Community 58 - ".send"
Cohesion: 0.16
Nodes (13): ForgotPasswordDto, IsEmail, IsNotEmpty, LoginDto, IsNotEmpty, IsString, RefreshTokenDto, IsNotEmpty (+5 more)

### Community 59 - "social-posts.controller.ts"
Cohesion: 0.15
Nodes (16): AdvisorModule, Module, AgentModule, Module, ClientsModule, Module, GoogleCalendarModule, Module (+8 more)

### Community 61 - "ClientsService"
Cohesion: 0.16
Nodes (7): JwtStrategy, active, config, Injectable, SessionClaims, TokenSubject, TokenType

### Community 62 - "keyword-matcher.service.ts"
Cohesion: 0.08
Nodes (21): N8nCallResult, N8nClientService, N8nFlow, Injectable, DEFAULT_PUBLIC_REPLIES, DEFAULT_TIKTOK_REPLIES, Bre11Result, Bre13Result (+13 more)

### Community 63 - "properties.service.ts"
Cohesion: 0.18
Nodes (9): GeneratePropertyDescriptionsDto, IsArray, IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Transform (+1 more)

### Community 64 - "RecommendationNotifierService"
Cohesion: 0.22
Nodes (5): AppointmentGoogleSyncService, Cron, Injectable, GoogleCalendarService, Injectable

### Community 65 - "AgentSettingsController"
Cohesion: 0.15
Nodes (11): AgentSettingsController, Body, Controller, Delete, Get, Param, Patch, Query (+3 more)

### Community 66 - ".uploadFile"
Cohesion: 0.18
Nodes (9): FilesController, Body, Controller, Delete, Get, Param, UseGuards, UploadedFile (+1 more)

### Community 67 - "internal-auth.guard.ts"
Cohesion: 0.21
Nodes (12): AiModule, Module, NotificationsModule, Module, PropertiesModule, Module, PropertyAlertsModule, Module (+4 more)

### Community 68 - "appointments.service.ts"
Cohesion: 0.19
Nodes (8): AlertRepliesService, AlertReplyKind, AlertReplyResult, ANSWERABLE, OPT_OUT_TEXT, lead, makeWorld(), Injectable

### Community 69 - "AppointmentsController"
Cohesion: 0.11
Nodes (12): AppointmentsController, Body, Controller, Delete, Get, Param, Patch, Query (+4 more)

### Community 70 - "SocialPostsController"
Cohesion: 0.30
Nodes (3): AppointmentAdvisorNoticesService, Cron, Injectable

### Community 71 - "Quick Reference"
Cohesion: 0.19
Nodes (15): DM_VARIABLES, DmProperty, firstName(), joinList(), m2(), renderAmbiguousDm(), renderDm(), renderTiktokReply() (+7 more)

### Community 72 - "Prisma Database Setup"
Cohesion: 0.09
Nodes (12): Headers, NotificationsController, Body, Controller, Delete, Get, Param, Patch (+4 more)

### Community 73 - "GoogleCalendarService"
Cohesion: 0.26
Nodes (4): LeadFollowupsService, leadName(), Cron, Injectable

### Community 74 - "place-search.ts"
Cohesion: 0.21
Nodes (16): GENERIC, inSector(), inText(), PlaceMatch, PlaceSource, placeTokens(), sameCompact(), searchByPlace() (+8 more)

### Community 75 - "ClientsController"
Cohesion: 0.06
Nodes (32): IsDate, ClientsController, Body, Controller, Delete, Get, Param, Patch (+24 more)

### Community 76 - "ConfigurationsService"
Cohesion: 0.18
Nodes (8): ConfigurationsController, Body, Controller, Get, Patch, UseGuards, ConfigurationsService, Injectable

### Community 77 - "DashboardService"
Cohesion: 0.18
Nodes (6): DashboardController, Controller, Get, UseGuards, DashboardService, Injectable

### Community 78 - ".handle"
Cohesion: 0.20
Nodes (6): AgentMediaService, mediaKey(), claims, nextTurn, Injectable, turnOf()

### Community 79 - "lead-capture-internal.controller.ts"
Cohesion: 0.29
Nodes (4): endOfEcuadorDay(), processSummary(), MyWorkService, Injectable

### Community 80 - "PropertiesService"
Cohesion: 0.22
Nodes (3): omitUndefined(), PropertiesService, Injectable

### Community 81 - "SocialPostsService"
Cohesion: 0.32
Nodes (3): AppointmentRemindersService, Cron, Injectable

### Community 82 - "Quick Reference"
Cohesion: 0.07
Nodes (28): bullcay, bullcayEnVenta, Call, Case, CASES, certag, certagPrecioFijo, Check (+20 more)

### Community 83 - "Prisma Database Setup"
Cohesion: 0.25
Nodes (18): CreateSocialPostDto, ListSocialPostsQuery, PropertyKeywordsDto, TestMatchDto, ArrayMaxSize, IsArray, IsBoolean, IsEnum (+10 more)

### Community 84 - "package.json"
Cohesion: 0.12
Nodes (15): Análisis causa raíz (múltiple, 4 issues actuando juntos):, Archivos modificados:, Cómo probar post-fix:, Debug logs:, Estado:, FIX APLICADO (5 pilares):, [FIX-APPLIED] debug-file-upload-stuck-41pct.md, Pilar 1: Vite proxy timeout 20min (+7 more)

### Community 85 - "PropertyDescriptionAiService"
Cohesion: 0.17
Nodes (5): cleanText(), PropertyDescriptionAiService, Inject, Injectable, stringList()

### Community 86 - "whatsapp-lines.controller.ts"
Cohesion: 0.22
Nodes (4): normalizePermalink(), SocialPostsService, Injectable, WA_SOURCES

### Community 87 - "WhatsappLinesController"
Cohesion: 0.10
Nodes (14): InboundHandler, InboundQueueService, Injectable, IntegrationEventsService, RecordEventInput, RecordEventResult, Injectable, InternalAuthGuard (+6 more)

### Community 88 - "UpdateAppointmentDto"
Cohesion: 0.18
Nodes (20): AppointmentOutcomeDto, AuthedRequest, CreateAppointmentDto, ListAppointmentsQuery, IsBoolean, IsEnum, IsIn, IsInt (+12 more)

### Community 89 - "lead-reports.service.ts"
Cohesion: 0.29
Nodes (5): LeadReportsController, Controller, Get, Query, UseGuards

### Community 90 - "CreatePropertyDto"
Cohesion: 0.12
Nodes (15): CreatePropertyDto, IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional (+7 more)

### Community 91 - "UpdatePropertyDto"
Cohesion: 0.13
Nodes (15): IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString (+7 more)

### Community 92 - "recommendation-battery.spec.ts"
Cohesion: 0.21
Nodes (12): BATTERY2_CLIENTS, BATTERY2_PROPERTIES, BATTERY_CITIES, BATTERY_CLIENTS, BATTERY_PROPERTIES, BatteryProperty, context, criteriaByClient (+4 more)

### Community 94 - "MongoDB Setup"
Cohesion: 0.10
Nodes (19): agendadoOk, busquedaSinResultado, busquedaVendida, Case, CASES, disponibilidad, Expected, faltanDatos (+11 more)

### Community 95 - "property-interests.controller.ts"
Cohesion: 0.23
Nodes (7): parseType(), presentDirectly(), searchOrder(), toPublic(), toUnavailable(), propertyVideoUrl(), VIDEO_HOSTS

### Community 96 - "eval-reply-auditor.ts"
Cohesion: 0.25
Nodes (4): EmailModule, Module, EmailService, Injectable

### Community 97 - "AdvisorToolsController"
Cohesion: 0.21
Nodes (10): CreateConfigurationDto, IsEmail, IsNotEmpty, IsOptional, IsString, IsUrl, IsUUID, MinLength (+2 more)

### Community 98 - "advisor-tools.controller.ts"
Cohesion: 0.13
Nodes (19): AdvisorCalendarService, Injectable, AdvisorToolsController, Body, Controller, HttpCode, UseGuards, CalendarToolAdvisorDto (+11 more)

### Community 99 - "configurations.controller.ts"
Cohesion: 0.22
Nodes (9): LEAD_OUTCOMES, LeadOutcome, AuthedRequest, LeadOutcomeDto, IsIn, IsOptional, IsString, MaxLength (+1 more)

### Community 100 - "InboundQueueService"
Cohesion: 0.15
Nodes (12): 1. Architecture design, 2. Technology Description, 3. Route definitions, 4.1 Authentication API, 4.2 User Management API, 4.3 Property Management API, 4. API definitions, 5. Server architecture diagram (+4 more)

### Community 101 - "PropertyAlertsController"
Cohesion: 0.22
Nodes (9): IsBoolean, IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min, UpdatePaymentMethodDto (+1 more)

### Community 102 - "MongoDB Setup"
Cohesion: 0.35
Nodes (4): SaleProcessesService, toNumber(), Injectable, valuesOf()

### Community 103 - "build-agents.ts"
Cohesion: 0.17
Nodes (10): 1. Product Overview, 2.1 User Roles, 2.2 Feature Module, 2.3 Page Details, 2. Core Features, 3. Core Process, 4.1 Design Style, 4.2 Page Design Overview (+2 more)

### Community 104 - "MySQL Setup"
Cohesion: 0.25
Nodes (3): ClientCriteriaAiService, Inject, Injectable

### Community 105 - "jest"
Cohesion: 0.15
Nodes (13): jest, collectCoverageFrom, coverageDirectory, moduleFileExtensions, rootDir, testEnvironment, testRegex, transform (+5 more)

### Community 106 - "scripts"
Cohesion: 0.15
Nodes (13): scripts, build, format, lint, start, start:debug, start:dev, start:prod (+5 more)

### Community 107 - "GoogleContactsService"
Cohesion: 0.22
Nodes (7): GoogleContactPayload, GoogleContactsService, people, toGoogleName(), Injectable, normalizeEmail(), normalizePhone()

### Community 108 - "alert-replies.service.ts"
Cohesion: 0.32
Nodes (9): dayNumber(), DAYS, local(), MONTHS, spokenDay(), spokenHour(), spokenSchedule(), spokenWhen() (+1 more)

### Community 109 - "build-agents.ts"
Cohesion: 0.16
Nodes (7): pickVariant(), CommentProcessor, event(), now, property, toDmProperty(), Injectable

### Community 110 - "MySQL Setup"
Cohesion: 0.18
Nodes (5): AgentCallbackService, claims, TUESDAY_10, Cron, Injectable

### Community 111 - "Sections"
Cohesion: 0.36
Nodes (4): main(), ReplyAuditorAiService, Inject, Injectable

### Community 112 - "PostgreSQL Setup"
Cohesion: 0.20
Nodes (9): ACTIVE, AppointmentRow, LeadRow, LeadWork, PERSON, PROPERTY, TASK_STAGES, WorkItem (+1 more)

### Community 113 - "Prisma Postgres Setup"
Cohesion: 0.33
Nodes (5): conversationSecret(), ConversationTokenGuard, Injectable, signConversationToken(), verifyConversationToken()

### Community 114 - "SQLite Setup"
Cohesion: 0.33
Nodes (3): bryan-realstate-back, Documentación, graphify

### Community 115 - "human-queue.ts"
Cohesion: 0.08
Nodes (30): prisma, prisma, HumanQueueDates, HumanQueueRow, humanQueueRows(), humanQueueState, base, NOT_PENDING (+22 more)

### Community 116 - "samplingParams"
Cohesion: 0.13
Nodes (12): CriteriaAiInput, CriteriaAiResult, CLIENT_CRITERIA_SCHEMA, CLIENT_CRITERIA_SYSTEM_PROMPT, NULLABLE_NUMBER, STRING_LIST, PropertyAlertMessageAiService, SCHEMA (+4 more)

### Community 118 - "AuthService"
Cohesion: 0.32
Nodes (3): refreshSecret(), TokensService, Injectable

### Community 119 - "internal.controller.ts"
Cohesion: 0.25
Nodes (7): guard(), makeConfig(), SECRET, valid(), InternalClaims, sha256Hex(), signInternalToken()

### Community 120 - "OutreachRepliesService"
Cohesion: 0.32
Nodes (5): ago(), chat(), identity, lead(), NOW

### Community 121 - "Sections"
Cohesion: 0.29
Nodes (6): Autenticación y Sesiones, Flujo de login, Guard y estrategia, Recuperación de contraseña, Renovación de sesión, Sesión en el frontend

### Community 122 - "PostgreSQL Setup"
Cohesion: 0.29
Nodes (6): Campos sensibles a tener presentes, Diagrama entidad-relación (núcleo de negocio), Enums de negocio, Modelo de Datos, Modelos de soporte, Relación con la automatización

### Community 124 - "SQLite Setup"
Cohesion: 0.33
Nodes (5): Arranque (`main.ts`), Convención por módulo, Estructura y Módulos, Guard de autenticación, Áreas cubiertas por módulo

### Community 125 - "SQL Server Setup"
Cohesion: 0.33
Nodes (6): Aplicando las mismas reglas aprendidas, Checklist específico Django antes de dar por bueno el deploy, Diferencias clave vs. Node/Nest, Dockerfile multi-stage para Django, Replicar este patrón para Python / Django, Workflow de GitHub Actions (idéntico en estructura al de Node)

### Community 126 - "dependencies"
Cohesion: 0.18
Nodes (11): @aws-sdk/client-s3, bcrypt, @nestjs/core, dependencies, @aws-sdk/client-s3, bcrypt, @nestjs/core, passport-jwt (+3 more)

### Community 127 - "EmailService"
Cohesion: 0.40
Nodes (4): baseAppt(), ec(), NOW, WorldOpts

### Community 128 - "LeadFollowupsService"
Cohesion: 0.33
Nodes (6): Alcance del proyecto — dos fases, Contexto y Problema, Documentos fuente, El negocio, El problema que origina el proyecto, Quién usa el sistema hoy

### Community 129 - "UsersService"
Cohesion: 0.33
Nodes (5): Arquitectura General, Dos caminos de entrada distintos hacia n8n, Fuentes de verdad compartidas, Piezas y responsabilidad, Vista de componentes

### Community 130 - "SQL Server Setup"
Cohesion: 0.33
Nodes (5): Autorización, Backend, Frontend, Impacto en Archivos, Pruebas

### Community 131 - "CockroachDB Setup"
Cohesion: 0.40
Nodes (4): Intereses (`property-interests`), Propiedades e Intereses, Propiedades (`properties`), Recomendación de clientes potenciales (IA)

### Community 132 - "README.md"
Cohesion: 0.20
Nodes (9): Compile and run the project, Deployment, Description, License, Project setup, Resources, Run tests, Stay in touch (+1 more)

### Community 133 - "ClientCriteriaAiService"
Cohesion: 0.40
Nodes (4): Archivos (`files`), Configuración de empresa (`configurations`), Procesos, Archivos y Configuración, Procesos (`processes`)

### Community 134 - ".update"
Cohesion: 0.40
Nodes (4): API REST de notificaciones (`notifications`), Cola de recomendaciones (`RecommendationQueueService`), Notificaciones y Colas, WebSocket de notificaciones (`NotificationsGateway`)

### Community 135 - "CockroachDB Setup"
Cohesion: 0.40
Nodes (4): Auditoría, Programación automática, Sincronización con Google Contacts, Un solo token para todo el sistema

### Community 136 - "client-criteria-ai.service.ts"
Cohesion: 0.40
Nodes (5): 1. Servicios en EasyPanel (una sola vez), 2. `.env` del backend de test (File Mount en `/app/.env`), 3. Secrets y variables en GitHub, 4. Verificación automática, Entorno de test: bryan-test.ecuadev.com

### Community 137 - "ReplyAuditorAiService"
Cohesion: 0.40
Nodes (5): Despliegue, General, Otros repositorios, Planes e incidencias, Índice — Backend

### Community 138 - "leads.service.spec.ts"
Cohesion: 0.80
Nodes (3): fallbackText(), isFallbackMessage(), normalize()

### Community 139 - "IntegrationsController"
Cohesion: 0.25
Nodes (5): IntegrationsController, Controller, Get, Param, UseGuards

### Community 142 - "PushSubscribeDto"
Cohesion: 0.28
Nodes (9): PushKeysDto, PushSubscribeDto, PushUnsubscribeDto, IsNotEmpty, IsString, IsUrl, MaxLength, Type (+1 more)

### Community 144 - "SendAlertDto"
Cohesion: 0.25
Nodes (8): ArrayMinSize, SendAlertDto, ArrayMaxSize, IsArray, IsString, IsUUID, MaxLength, MinLength

### Community 145 - "exclude"
Cohesion: 0.25
Nodes (7): dist, node_modules, **/*spec.ts, test, exclude, extends, ./tsconfig.json

### Community 147 - "env.validation.ts"
Cohesion: 0.50
Nodes (3): Clientes (`clients`), Usuarios (`users`), Usuarios y Clientes

### Community 149 - "NestJS Best Practices"
Cohesion: 0.50
Nodes (3): Lista Negra (Blacklist), Uso desde el panel, Uso desde WhatsApp

### Community 150 - "1. Architecture"
Cohesion: 0.50
Nodes (4): config(), pushWorld(), send, VAPID

### Community 151 - "2. Dependency Injection"
Cohesion: 0.20
Nodes (6): LeadOutcomeService, Injectable, MyWorkController, Controller, Get, UseGuards

### Community 153 - "package.json"
Cohesion: 0.29
Nodes (6): author, description, license, name, private, version

### Community 154 - "maps-url.ts"
Cohesion: 0.26
Nodes (7): assertMapsUrl(), fetchMapsUrl(), MAPS_HOST_SUFFIXES, MAPS_HOSTS, propertyModelFields, propertyInclude, publicPropertySelect

### Community 158 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, module, moduleResolution, noImplicitAny, extends, ./tsconfig.json

### Community 159 - "4. Security"
Cohesion: 0.39
Nodes (6): isBlank(), isTrue(), base, KEY, validateEnv(), WEAK_SECRETS

### Community 160 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 163 - "ts-node"
Cohesion: 0.50
Nodes (3): ec(), makeWorld(), NOW

### Community 167 - "google-auth.module.ts"
Cohesion: 0.40
Nodes (4): GoogleAuthModule, Module, GoogleContactsModule, Module

### Community 171 - "SaveBalanceDto"
Cohesion: 0.40
Nodes (4): SaveBalanceDto, IsNumber, Max, Min

### Community 173 - "RedisLifecycle"
Cohesion: 0.40
Nodes (3): RedisLifecycle, Inject, Injectable

### Community 177 - "N8nModule"
Cohesion: 0.67
Nodes (3): N8nModule, Global, Module

### Community 178 - "ProfilesModule"
Cohesion: 0.67
Nodes (3): ProfilesModule, Global, Module

### Community 184 - "GoogleAuthCodeDto"
Cohesion: 0.50
Nodes (3): GoogleAuthCodeDto, IsNotEmpty, IsString

### Community 190 - "google-calendar.service.ts"
Cohesion: 0.22
Nodes (5): TYPE_LABEL, googleDown, setup(), BusyInterval, CalendarEventInput

### Community 191 - "RangeQuery"
Cohesion: 0.67
Nodes (3): RangeQuery, IsISO8601, IsOptional

### Community 193 - "RedisModule"
Cohesion: 0.67
Nodes (3): RedisModule, Global, Module

## Knowledge Gaps
- **557 isolated node(s):** `$schema`, `collection`, `sourceRoot`, `deleteOutDir`, `name` (+552 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **69 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PrismaService` connect `N8nClientService` to `ProfilesService`, `PrismaService`, `leads.service.ts`, `CreateProcessDto`, `agent-tools.controller.ts`, `sync-contacts.service.ts`, `evolution.processor.ts`, `upload-policy.ts`, `permissions.guard.ts`, `client-criteria.service.ts`, `app.module.ts`, `OpenAiUsageService`, `agent-calendar.service.ts`, `blacklist.controller.ts`, `PropertyInterestsController`, `agent-tools.service.ts`, `shared-post.service.ts`, `maps-url.ts`, `property-checklist.service.ts`, `RecommendationsService`, `appointment-advisor-notices.service.ts`, `match-engine.service.ts`, `users.controller.ts`, `recommendations.module.ts`, `FilesService`, `auth.module.ts`, `GoogleAuthService`, `NotificationsController`, `property-proposal.service.ts`, `clients.service.ts`, `reply-audit.service.ts`, `.send`, `google-calendar.service.ts`, `keyword-matcher.service.ts`, `RecommendationNotifierService`, `AgentSettingsController`, `appointments.service.ts`, `Prisma Database Setup`, `ClientsController`, `ConfigurationsService`, `DashboardService`, `lead-capture-internal.controller.ts`, `PropertyDescriptionAiService`, `whatsapp-lines.controller.ts`, `WhatsappLinesController`, `package.json`, `AdvisorToolsController`, `advisor-tools.controller.ts`, `MongoDB Setup`, `MySQL Setup`, `PostgreSQL Setup`, `human-queue.ts`, `AuthService`?**
  _High betweenness centrality (0.289) - this node is a cross-community bridge._
- **Why does `RequirePermission()` connect `permissions.guard.ts` to `property-alerts.service.ts`, `sale-processes.service.ts`, `ProfilesService`, `PrismaService`, `leads.service.ts`, `CreateProcessDto`, `IntegrationsController`, `OpenAiUsageService`, `blacklist.controller.ts`, `SyncContactsService`, `PropertyInterestsController`, `EvolutionApiService`, `2. Dependency Injection`, `property-checklist.service.ts`, `RecommendationsService`, `comment.processor.ts`, `recommendations.module.ts`, `PropertiesController`, `lead-capture.module.ts`, `UsersController`, `AgentSettingsController`, `.uploadFile`, `AppointmentsController`, `Prisma Database Setup`, `ClientsController`, `ConfigurationsService`, `DashboardService`, `Prisma Database Setup`, `UpdateAppointmentDto`, `lead-reports.service.ts`, `configurations.controller.ts`?**
  _High betweenness centrality (0.175) - this node is a cross-community bridge._
- **Why does `prisma` connect `human-queue.ts` to `devDependencies`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **What connects `$schema`, `collection`, `sourceRoot` to the rest of the system?**
  _557 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `property-alerts.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07744107744107744 - nodes in this community are weakly interconnected._
- **Should `ProfilesService` be split into smaller, more focused modules?**
  _Cohesion score 0.07346938775510205 - nodes in this community are weakly interconnected._
- **Should `PrismaService` be split into smaller, more focused modules?**
  _Cohesion score 0.0927536231884058 - nodes in this community are weakly interconnected._