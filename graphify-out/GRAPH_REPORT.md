# Graph Report - backend  (2026-12-29)

## Corpus Check
- 414 files · ~207,438 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3301 nodes · 7711 edges · 227 communities (161 shown, 66 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 33 edges (avg confidence: 0.75)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c0436129`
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
6. `ConversationClaims` - 39 edges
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

## Communities (227 total, 66 thin omitted)

### Community 0 - "property-alerts.service.ts"
Cohesion: 0.09
Nodes (24): POOR_QUALITY, whatsappQualityIsPoor(), ALERT_BUTTONS, AlertFacts, buildAlertFacts(), factsHash(), fallbackAlertText(), m2() (+16 more)

### Community 1 - "sale-processes.service.ts"
Cohesion: 0.24
Nodes (7): SaleProcessesController, Body, Controller, Get, Param, Patch, UseGuards

### Community 2 - "ProfilesService"
Cohesion: 0.07
Nodes (27): CreateProfileDto, IsBoolean, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, UpdateProfileDto (+19 more)

### Community 3 - "PrismaService"
Cohesion: 0.07
Nodes (23): N8nCallResult, N8nFlow, InboundHandler, AddMessageInput, EnsureLeadInput, PauseReason, STAGE_LABEL, UpsertIdentityInput (+15 more)

### Community 4 - "leads.service.ts"
Cohesion: 0.16
Nodes (18): ConvertLeadDto, ListLeadsQuery, IsBoolean, IsEmail, IsEnum, IsIn, IsInt, IsISO8601 (+10 more)

### Community 5 - "CreateProcessDto"
Cohesion: 0.08
Nodes (26): CreateProcessDto, ExpenseDto, IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString (+18 more)

### Community 6 - "agent-tools.controller.ts"
Cohesion: 0.13
Nodes (44): IsDefined, req, PROFILE_FIELDS, AgentBaseDto, AlertsPreferenceDto, AvailabilityDto, BookAppointmentDto, CallRequestDto (+36 more)

### Community 7 - "sync-contacts.service.ts"
Cohesion: 0.15
Nodes (15): ParsedContact, RawContactInput, GoogleContactPayload, ExistingClientIndex, hasEnoughDigitsForAi(), PreviewCandidate, SyncContactsService, Injectable (+7 more)

### Community 9 - "upload-policy.ts"
Cohesion: 0.28
Nodes (9): AppModule, Module, allowedOrigins(), corsOrigin(), isOriginAllowed(), prod, bootstrap(), parseIntegerMs() (+1 more)

### Community 10 - "permissions.guard.ts"
Cohesion: 0.17
Nodes (14): JwtAuthGuard, Injectable, tmpDir, AuthReq, AuthedRequest, AuthReq, AuthenticatedRequest, PermissionsGuard (+6 more)

### Community 11 - "client-criteria.service.ts"
Cohesion: 0.10
Nodes (24): ClientCriteriaAiService, Inject, Injectable, ClientCriteriaService, ClientSource, criteriaHashOf(), ExtractionSummary, FEATURES (+16 more)

### Community 12 - "app.module.ts"
Cohesion: 0.16
Nodes (14): IncomingImagesService, Media, PendingMessage, SUPPORTED, Injectable, captionOf(), clean(), documentsOf() (+6 more)

### Community 13 - "OpenAiUsageService"
Cohesion: 0.11
Nodes (15): AiController, Body, Controller, Get, Put, Query, UseGuards, costsErrorMessage() (+7 more)

### Community 14 - "criteria-parser.ts"
Cohesion: 0.14
Nodes (31): expandAreaThousands(), HOUSE, LAND, MoneyHit, parseArea(), parseClientCriteria(), parseFeatures(), parseIntent() (+23 more)

### Community 15 - "reply-validator.ts"
Cohesion: 0.11
Nodes (31): AgentIntent, ALLOWED_INTENTS, BOOKING_CLAIMS, BOOKING_INTENTS, bookingIntent(), claimsBooking(), CODE_FACT, CODE_IN_PARENS (+23 more)

### Community 16 - "CaptureCoreService"
Cohesion: 0.30
Nodes (10): HeartbeatDto, InboundCommentDto, InboundEventDto, IsIn, IsISO8601, IsObject, IsOptional, IsString (+2 more)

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
Cohesion: 0.07
Nodes (23): IsDateString, CreatePropertyInterestDto, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, UpdatePropertyInterestDto (+15 more)

### Community 21 - "property-description-ai.service.ts"
Cohesion: 0.09
Nodes (26): PROPERTY_DESCRIPTION_SCHEMA, PROPERTY_DESCRIPTION_SYSTEM_PROMPT, cleanText(), PropertyDescriptionAiService, PropertyDescriptions, PropertyDescriptionSource, property, SPELLED_NUMBERS (+18 more)

### Community 22 - "agent-tools.service.ts"
Cohesion: 0.13
Nodes (25): percentLabel(), PropertySearchResult, PublicProperty, SaveLeadDataInput, SIMILAR_TYPES, claims, UNAVAILABLE_PROPERTY, appendAssistantNote() (+17 more)

### Community 23 - "EvolutionApiService"
Cohesion: 0.06
Nodes (32): IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Matches (+24 more)

### Community 24 - "appointment-reminders.service.ts"
Cohesion: 0.08
Nodes (31): AppointmentRemindersService, ApptRow, ReminderRunResult, resolveReminderLine(), baseAppt(), ec(), NOW, WorldOpts (+23 more)

### Community 25 - "chatwoot.processor.ts"
Cohesion: 0.12
Nodes (8): build(), chatwootBotPaused(), ChatwootProcessor, STATUS, Injectable, ClientFlowService, Injectable, ChatwootEventData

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
Cohesion: 0.06
Nodes (23): Inject, N8nClientService, Injectable, AlertRepliesService, Injectable, ContactGuardService, Injectable, Inject (+15 more)

### Community 30 - "Post"
Cohesion: 0.24
Nodes (13): latest(), LeadFacts, leadTask(), olderThan(), processMovedAt(), ProcessRow, sortTasks(), ago() (+5 more)

### Community 31 - "AgentToolsService"
Cohesion: 0.19
Nodes (9): AgentToolsService, parseType(), presentDirectly(), searchOrder(), toPublic(), toUnavailable(), Injectable, ConversationClaims (+1 more)

### Community 32 - "appointment-advisor-notices.service.ts"
Cohesion: 0.21
Nodes (13): AiModule, Module, FilesModule, Module, PrismaModule, Global, Module, PropertyInterestsModule (+5 more)

### Community 33 - "contact-ai-parser.service.ts"
Cohesion: 0.12
Nodes (9): ContactAiParserService, INTEREST_START_WORDS, RawAiOutput, joseInput, Inject, Injectable, buildContactParserSystemPrompt(), CONTACT_PARSER_SCHEMA (+1 more)

### Community 34 - "comment.processor.ts"
Cohesion: 0.14
Nodes (10): SocialPostsController, Body, Controller, Delete, Get, Param, Patch, Put (+2 more)

### Community 35 - "match-engine.service.ts"
Cohesion: 0.15
Nodes (16): row(), criteriaFromRow(), firstAreaInText(), clientMatchHash(), emptySummary(), MatchEngineService, minutesToCenterInText(), positive() (+8 more)

### Community 36 - "match-rules.ts"
Cohesion: 0.12
Nodes (22): FEATURE_PATTERNS, SERVICE_PATTERNS, USE_PATTERNS, ClientCriteriaData, ParseResult, PropertyMatchData, evaluateMatch(), LAND_TYPES (+14 more)

### Community 37 - "users.controller.ts"
Cohesion: 0.11
Nodes (19): ChangePasswordDto, IsNotEmpty, IsOptional, IsString, MinLength, CreateUserDto, IsEmail, IsEnum (+11 more)

### Community 38 - "reply-auditor-ai.service.ts"
Cohesion: 0.14
Nodes (9): AUDIT_RULES, AUDIT_SCHEMA, AuditVerdict, HANDOFF_SCHEMA, HandoffMessageInput, ReplyAuditInput, ReplyAuditResult, input (+1 more)

### Community 39 - "recommendations.module.ts"
Cohesion: 0.08
Nodes (26): CreditInstitutionsController, req, Body, Controller, Delete, Get, Param, Patch (+18 more)

### Community 40 - "FilesService"
Cohesion: 0.18
Nodes (9): FilesController, Body, Controller, Delete, Get, Param, UseGuards, UploadedFile (+1 more)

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
Cohesion: 0.09
Nodes (18): FakeJob, AgentDispatchService, DEBOUNCE_MS, newestCreatedAt(), Injectable, turnKey(), signConversationToken(), AgentTurn (+10 more)

### Community 46 - "auth.module.ts"
Cohesion: 0.15
Nodes (10): Header, LeadsController, Body, Controller, Delete, Get, Param, Patch (+2 more)

### Community 47 - "GoogleAuthService"
Cohesion: 0.17
Nodes (5): GoogleAuthService, GoogleConnectionState, OAuth2Client, REQUIRED_GOOGLE_SCOPES, Injectable

### Community 48 - "NotificationsController"
Cohesion: 0.23
Nodes (13): computeProgress(), isStageComplete(), MANUAL_STAGES, newSaleProcessCreate, STAGE_FIELDS, STAGE_LABELS, STAGE_ORDER, stageHasData() (+5 more)

### Community 49 - "advisor-calendar-tool.service.ts"
Cohesion: 0.18
Nodes (18): addDays(), EC_LOCALE_OPTS, ecDayStartMs(), ecYmd(), hora(), ListCalendarInput, resolveTargetDay(), Busy (+10 more)

### Community 50 - "UpdateAgentSettingsDto"
Cohesion: 0.15
Nodes (21): CompanyFaqDto, FAQ_TOPICS, REMINDER_LINES, ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn (+13 more)

### Community 51 - "property-proposal.service.ts"
Cohesion: 0.13
Nodes (13): area(), buildProposalPdf(), COLORS, mapLimit(), money(), parseServices(), PROPERTY_TYPE_LABELS, PropertyProposalService (+5 more)

### Community 52 - "RequirePermission"
Cohesion: 0.20
Nodes (4): AppointmentAdvisorNoticesService, NOW, Cron, Injectable

### Community 53 - "clients.service.ts"
Cohesion: 0.09
Nodes (28): CallResult, LeadRow, ContactPreferences, AgentSkipReason, DAY_NAMES, DEFAULT_VISIT_HOURS, ecuadorWallClock(), isWithinSchedule() (+20 more)

### Community 54 - "lead-capture.module.ts"
Cohesion: 0.18
Nodes (11): AgentToolsController, blockReasonKey(), Req, silentKey(), Body, Controller, HttpCode, UseGuards (+3 more)

### Community 55 - "lead-followups.service.ts"
Cohesion: 0.25
Nodes (3): LeadsService, baseLead, Injectable

### Community 56 - "UsersController"
Cohesion: 0.13
Nodes (10): Body, Controller, Delete, Get, Param, Patch, UseGuards, UsersController (+2 more)

### Community 57 - "reply-audit.service.ts"
Cohesion: 0.13
Nodes (14): allowedHosts(), BLOCK_REASONS, describeBlock(), HandoffContext, NO_ESCALATION, ReplyAuditOutcome, ReplyAuditService, RULE_NAMES (+6 more)

### Community 58 - ".send"
Cohesion: 0.06
Nodes (29): AuthController, Body, Controller, Get, HttpCode, UseGuards, AuthService, Injectable (+21 more)

### Community 59 - "social-posts.controller.ts"
Cohesion: 0.19
Nodes (14): ClientsModule, Module, GoogleCalendarModule, Module, InternalModule, Module, LeadCaptureModule, Module (+6 more)

### Community 60 - "auth.service.ts"
Cohesion: 0.12
Nodes (14): GoogleContactSelectionDto, IsArray, IsOptional, IsString, GoogleToDbSyncDto, IsArray, IsBoolean, IsOptional (+6 more)

### Community 61 - "ClientsService"
Cohesion: 0.12
Nodes (13): AuthModule, Module, JwtStrategy, active, config, Injectable, SessionClaims, TokensModule (+5 more)

### Community 62 - "keyword-matcher.service.ts"
Cohesion: 0.09
Nodes (16): AlertReplyKind, AlertReplyResult, ANSWERABLE, OPT_OUT_TEXT, lead, makeWorld(), containsKeyword(), isLive() (+8 more)

### Community 63 - "properties.service.ts"
Cohesion: 0.17
Nodes (9): GeneratePropertyDescriptionsDto, IsArray, IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Transform (+1 more)

### Community 64 - "RecommendationNotifierService"
Cohesion: 0.19
Nodes (5): AppointmentGoogleSyncService, Cron, Injectable, GoogleCalendarService, Injectable

### Community 65 - "AgentSettingsController"
Cohesion: 0.15
Nodes (12): AgentSettingsController, Body, Controller, Delete, Get, Param, Patch, Query (+4 more)

### Community 66 - ".uploadFile"
Cohesion: 0.20
Nodes (18): AppointmentOutcomeDto, CreateAppointmentDto, ListAppointmentsQuery, IsBoolean, IsEnum, IsIn, IsInt, IsISO8601 (+10 more)

### Community 67 - "internal-auth.guard.ts"
Cohesion: 0.18
Nodes (10): parseIntegerMb(), parseIntegerMs(), ALLOWED_EXTENSIONS, extensionOf(), IMAGE_TYPES, isImagePath(), OTHER_TYPES, UploadType (+2 more)

### Community 68 - "appointments.service.ts"
Cohesion: 0.11
Nodes (12): AiConfig, HandoffNoteAiService, IMAGE_SCHEMA, ImageDescription, oneLine(), make(), SUMMARY_SCHEMA, TranscriptLine (+4 more)

### Community 69 - "AppointmentsController"
Cohesion: 0.18
Nodes (7): FilesService, Injectable, PublicFilesController, Controller, Get, Param, Res

### Community 70 - "SocialPostsController"
Cohesion: 0.07
Nodes (15): Inject, Optional, CaptureCoreService, CLOSED_STAGES, identity, Injectable, ACTIVE, APPOINTMENT_OUTCOMES (+7 more)

### Community 71 - "Quick Reference"
Cohesion: 0.15
Nodes (21): DEFAULT_TIKTOK_REPLIES, DM_VARIABLES, DmProperty, firstName(), joinList(), m2(), pickVariant(), renderAmbiguousDm() (+13 more)

### Community 72 - "Prisma Database Setup"
Cohesion: 0.11
Nodes (10): Headers, NotificationsController, Body, Controller, Delete, Get, Param, Patch (+2 more)

### Community 73 - "GoogleCalendarService"
Cohesion: 0.18
Nodes (9): AppointmentsController, Body, Controller, Delete, Get, Param, Patch, Query (+1 more)

### Community 74 - "place-search.ts"
Cohesion: 0.22
Nodes (15): GENERIC, inSector(), inText(), PlaceMatch, PlaceSource, placeTokens(), sameCompact(), searchByPlace() (+7 more)

### Community 75 - "ClientsController"
Cohesion: 0.06
Nodes (32): IsDate, ClientsController, Body, Controller, Delete, Get, Param, Patch (+24 more)

### Community 76 - "ConfigurationsService"
Cohesion: 0.11
Nodes (18): ConfigurationsController, Body, Controller, Get, Patch, UseGuards, ConfigurationsService, Injectable (+10 more)

### Community 77 - "DashboardService"
Cohesion: 0.15
Nodes (7): DashboardController, Controller, Get, UseGuards, DashboardService, notDeleted, Injectable

### Community 78 - ".handle"
Cohesion: 0.14
Nodes (13): AgentMediaService, mediaKey(), PendingPhotos, claims, nextTurn, Injectable, turnOf(), propertyVideoUrl() (+5 more)

### Community 79 - "lead-capture-internal.controller.ts"
Cohesion: 0.29
Nodes (4): endOfEcuadorDay(), processSummary(), MyWorkService, Injectable

### Community 80 - "PropertiesService"
Cohesion: 0.22
Nodes (3): omitUndefined(), PropertiesService, Injectable

### Community 81 - "SocialPostsService"
Cohesion: 0.09
Nodes (15): ConnectedSocket, NotificationsGateway, SocketUserPayload, Injectable, CreateNotificationInput, PushPayload, PushSubscriptionInput, config() (+7 more)

### Community 82 - "Quick Reference"
Cohesion: 0.06
Nodes (35): annex(), bullcay, bullcayEnVenta, Call, Case, CASES, certag, certagPrecioFijo (+27 more)

### Community 83 - "Prisma Database Setup"
Cohesion: 0.25
Nodes (18): CreateSocialPostDto, ListSocialPostsQuery, PropertyKeywordsDto, TestMatchDto, ArrayMaxSize, IsArray, IsBoolean, IsEnum (+10 more)

### Community 84 - "package.json"
Cohesion: 0.12
Nodes (15): Análisis causa raíz (múltiple, 4 issues actuando juntos):, Archivos modificados:, Cómo probar post-fix:, Debug logs:, Estado:, FIX APLICADO (5 pilares):, [FIX-APPLIED] debug-file-upload-stuck-41pct.md, Pilar 1: Vite proxy timeout 20min (+7 more)

### Community 85 - "PropertyDescriptionAiService"
Cohesion: 0.22
Nodes (6): PropertyAlertsController, Body, Controller, Get, Param, UseGuards

### Community 87 - "WhatsappLinesController"
Cohesion: 0.20
Nodes (15): EvolutionMessageDataDto, InboundEvolutionDto, OutboundEvolutionMessageDto, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional (+7 more)

### Community 88 - "UpdateAppointmentDto"
Cohesion: 0.23
Nodes (4): InboundQueueService, Injectable, IntegrationEventsService, Injectable

### Community 89 - "lead-reports.service.ts"
Cohesion: 0.18
Nodes (9): LeadReportsController, Controller, Get, Query, UseGuards, LeadReportsService, REACHED_VISIT, REPLIED (+1 more)

### Community 90 - "CreatePropertyDto"
Cohesion: 0.13
Nodes (15): CreatePropertyDto, IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional (+7 more)

### Community 91 - "UpdatePropertyDto"
Cohesion: 0.13
Nodes (15): IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString (+7 more)

### Community 92 - "recommendation-battery.spec.ts"
Cohesion: 0.21
Nodes (12): BATTERY2_CLIENTS, BATTERY2_PROPERTIES, BATTERY_CITIES, BATTERY_CLIENTS, BATTERY_PROPERTIES, BatteryProperty, context, criteriaByClient (+4 more)

### Community 93 - "package.json"
Cohesion: 0.12
Nodes (8): RecomputeSummary, RecommendationNotifierService, Injectable, PENDING_STATES, RecommendationJob, RecommendationsSchedulerService, SyncSummary, Injectable

### Community 94 - "MongoDB Setup"
Cohesion: 0.10
Nodes (19): agendadoOk, busquedaSinResultado, busquedaVendida, Case, CASES, disponibilidad, Expected, faltanDatos (+11 more)

### Community 95 - "property-interests.controller.ts"
Cohesion: 0.24
Nodes (5): LeadCaptureInternalController, Body, Controller, HttpCode, UseGuards

### Community 96 - "eval-reply-auditor.ts"
Cohesion: 0.25
Nodes (4): AdvisorCalendarService, Injectable, AdvisorCalendarToolService, Injectable

### Community 97 - "AdvisorToolsController"
Cohesion: 0.33
Nodes (5): InternalController, Body, Controller, HttpCode, UseGuards

### Community 98 - "advisor-tools.controller.ts"
Cohesion: 0.16
Nodes (17): AdvisorToolsController, Body, Controller, HttpCode, UseGuards, CalendarToolAdvisorDto, ListCalendarAdvisorDto, RegisterClientAdvisorDto (+9 more)

### Community 99 - "configurations.controller.ts"
Cohesion: 0.18
Nodes (11): ALLOWED_FROM, LEAD_OUTCOMES, LeadOutcome, STAGE_FOR, AuthedRequest, LeadOutcomeDto, IsIn, IsOptional (+3 more)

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
Cohesion: 0.40
Nodes (4): make(), read, T0, reply()

### Community 105 - "jest"
Cohesion: 0.15
Nodes (13): jest, collectCoverageFrom, coverageDirectory, moduleFileExtensions, rootDir, testEnvironment, testRegex, transform (+5 more)

### Community 106 - "scripts"
Cohesion: 0.15
Nodes (13): scripts, build, format, lint, start, start:debug, start:dev, start:prod (+5 more)

### Community 107 - "GoogleContactsService"
Cohesion: 0.24
Nodes (4): GoogleContactsService, people, toGoogleName(), Injectable

### Community 108 - "alert-replies.service.ts"
Cohesion: 0.32
Nodes (9): dayNumber(), DAYS, local(), MONTHS, spokenDay(), spokenHour(), spokenSchedule(), spokenWhen() (+1 more)

### Community 109 - "build-agents.ts"
Cohesion: 0.18
Nodes (5): CommentProcessor, event(), now, property, Injectable

### Community 110 - "MySQL Setup"
Cohesion: 0.16
Nodes (6): AgentCallbackService, claims, TUESDAY_10, Cron, Injectable, Inject

### Community 111 - "Sections"
Cohesion: 0.36
Nodes (4): main(), ReplyAuditorAiService, Inject, Injectable

### Community 112 - "PostgreSQL Setup"
Cohesion: 0.20
Nodes (9): ACTIVE, AppointmentRow, LeadRow, LeadWork, PERSON, PROPERTY, TASK_STAGES, WorkItem (+1 more)

### Community 113 - "Prisma Postgres Setup"
Cohesion: 0.36
Nodes (4): conversationSecret(), ConversationTokenGuard, Injectable, verifyConversationToken()

### Community 114 - "SQLite Setup"
Cohesion: 0.33
Nodes (3): bryan-realstate-back, Documentación, graphify

### Community 115 - "human-queue.ts"
Cohesion: 0.40
Nodes (5): AttentionFacts, ago(), answered, facts(), now

### Community 116 - "samplingParams"
Cohesion: 0.13
Nodes (12): CriteriaAiInput, CriteriaAiResult, CLIENT_CRITERIA_SCHEMA, CLIENT_CRITERIA_SYSTEM_PROMPT, NULLABLE_NUMBER, STRING_LIST, PropertyAlertMessageAiService, SCHEMA (+4 more)

### Community 118 - "AuthService"
Cohesion: 0.25
Nodes (6): DEFAULT_PUBLIC_REPLIES, DEFAULT_SOURCE, HOSTS, normalizePermalink(), RecentPost, WA_SOURCES

### Community 119 - "internal.controller.ts"
Cohesion: 0.18
Nodes (11): InternalAuthGuard, safeEqual(), guard(), makeConfig(), SECRET, valid(), Inject, Injectable (+3 more)

### Community 120 - "OutreachRepliesService"
Cohesion: 0.32
Nodes (5): ago(), chat(), identity, lead(), NOW

### Community 121 - "Sections"
Cohesion: 0.29
Nodes (6): Autenticación y Sesiones, Flujo de login, Guard y estrategia, Recuperación de contraseña, Renovación de sesión, Sesión en el frontend

### Community 122 - "PostgreSQL Setup"
Cohesion: 0.29
Nodes (6): Campos sensibles a tener presentes, Diagrama entidad-relación (núcleo de negocio), Enums de negocio, Modelo de Datos, Modelos de soporte, Relación con la automatización

### Community 123 - "Prisma Postgres Setup"
Cohesion: 0.50
Nodes (3): RecordEventInput, RecordEventResult, sanitizePayload()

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
Cohesion: 0.17
Nodes (16): prisma, prisma, HumanQueueDates, HumanQueueRow, humanQueueRows(), humanQueueState, base, NOT_PENDING (+8 more)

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
Cohesion: 0.22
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
Cohesion: 0.33
Nodes (3): propertyModelFields, propertyInclude, publicPropertySelect

### Community 151 - "2. Dependency Injection"
Cohesion: 0.33
Nodes (4): MyWorkController, Controller, Get, UseGuards

### Community 153 - "package.json"
Cohesion: 0.29
Nodes (6): author, description, license, name, private, version

### Community 154 - "maps-url.ts"
Cohesion: 0.48
Nodes (4): assertMapsUrl(), fetchMapsUrl(), MAPS_HOST_SUFFIXES, MAPS_HOSTS

### Community 158 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, module, moduleResolution, noImplicitAny, extends, ./tsconfig.json

### Community 159 - "4. Security"
Cohesion: 0.39
Nodes (6): isBlank(), isTrue(), base, KEY, validateEnv(), WEAK_SECRETS

### Community 160 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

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
Cohesion: 0.07
Nodes (28): AdvisorModule, Module, AgentModule, Module, BlacklistModule, Module, ConfigurationsModule, Module (+20 more)

### Community 178 - "ProfilesModule"
Cohesion: 0.28
Nodes (5): elapsed(), LeadAttentionAlertsService, Cron, Inject, Injectable

### Community 184 - "GoogleAuthCodeDto"
Cohesion: 0.50
Nodes (3): GoogleAuthCodeDto, IsNotEmpty, IsString

### Community 190 - "google-calendar.service.ts"
Cohesion: 0.22
Nodes (5): TYPE_LABEL, googleDown, setup(), BusyInterval, CalendarEventInput

### Community 191 - "RangeQuery"
Cohesion: 0.67
Nodes (3): RangeQuery, IsISO8601, IsOptional

### Community 194 - "RedisModule"
Cohesion: 0.67
Nodes (3): RedisModule, Global, Module

## Knowledge Gaps
- **566 isolated node(s):** `$schema`, `collection`, `sourceRoot`, `deleteOutDir`, `name` (+561 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **66 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PrismaService` connect `N8nClientService` to `property-alerts.service.ts`, `ProfilesService`, `PrismaService`, `CreateProcessDto`, `agent-tools.controller.ts`, `sync-contacts.service.ts`, `evolution.processor.ts`, `permissions.guard.ts`, `IntegrationsController`, `app.module.ts`, `OpenAiUsageService`, `client-criteria.service.ts`, `CaptureCoreService`, `agent-calendar.service.ts`, `blacklist.controller.ts`, `PropertyInterestsController`, `agent-tools.service.ts`, `1. Architecture`, `appointment-reminders.service.ts`, `chatwoot.processor.ts`, `shared-post.service.ts`, `property-checklist.service.ts`, `RecommendationsService`, `appointment-advisor-notices.service.ts`, `match-engine.service.ts`, `users.controller.ts`, `recommendations.module.ts`, `agent-dispatch.service.ts`, `GoogleAuthService`, `NotificationsController`, `ProfilesModule`, `property-proposal.service.ts`, `clients.service.ts`, `lead-followups.service.ts`, `UsersController`, `reply-audit.service.ts`, `.send`, `auth.service.ts`, `google-calendar.service.ts`, `keyword-matcher.service.ts`, `RecommendationNotifierService`, `AgentSettingsController`, `internal-auth.guard.ts`, `appointments.service.ts`, `SocialPostsController`, `Quick Reference`, `ClientsController`, `ConfigurationsService`, `DashboardService`, `.handle`, `lead-capture-internal.controller.ts`, `SocialPostsService`, `whatsapp-lines.controller.ts`, `WhatsappLinesController`, `UpdateAppointmentDto`, `lead-reports.service.ts`, `package.json`, `property-interests.controller.ts`, `eval-reply-auditor.ts`, `AdvisorToolsController`, `advisor-tools.controller.ts`, `configurations.controller.ts`, `MongoDB Setup`, `MySQL Setup`, `PostgreSQL Setup`, `AuthService`, `Prisma Postgres Setup`, `EmailService`?**
  _High betweenness centrality (0.292) - this node is a cross-community bridge._
- **Why does `RequirePermission()` connect `permissions.guard.ts` to `sale-processes.service.ts`, `ProfilesService`, `CreateProcessDto`, `IntegrationsController`, `OpenAiUsageService`, `blacklist.controller.ts`, `SyncContactsService`, `PropertyInterestsController`, `EvolutionApiService`, `2. Dependency Injection`, `property-checklist.service.ts`, `RecommendationsService`, `comment.processor.ts`, `users.controller.ts`, `recommendations.module.ts`, `FilesService`, `PropertiesController`, `auth.module.ts`, `lead-capture.module.ts`, `UsersController`, `properties.service.ts`, `AgentSettingsController`, `Prisma Database Setup`, `GoogleCalendarService`, `ClientsController`, `ConfigurationsService`, `DashboardService`, `Prisma Database Setup`, `PropertyDescriptionAiService`, `lead-reports.service.ts`, `configurations.controller.ts`?**
  _High betweenness centrality (0.131) - this node is a cross-community bridge._
- **Why does `prisma` connect `EmailService` to `devDependencies`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **What connects `$schema`, `collection`, `sourceRoot` to the rest of the system?**
  _566 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `property-alerts.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08862745098039215 - nodes in this community are weakly interconnected._
- **Should `ProfilesService` be split into smaller, more focused modules?**
  _Cohesion score 0.07227891156462585 - nodes in this community are weakly interconnected._
- **Should `PrismaService` be split into smaller, more focused modules?**
  _Cohesion score 0.0726950354609929 - nodes in this community are weakly interconnected._