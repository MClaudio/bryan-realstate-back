# Graph Report - backend  (2026-12-27)

## Corpus Check
- 401 files · ~189,368 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3160 nodes · 7286 edges · 224 communities (156 shown, 68 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 26 edges (avg confidence: 0.75)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `dbe62531`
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
- @types/passport-jwt
- isFallbackMessage
- SaveBalanceDto
- RedisLifecycle
- update-auth.dto.ts
- update-file.dto.ts
- GoogleAuthCodeDto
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
- @nestjs/jwt
- @nestjs/mapped-types
- @nestjs/passport
- @nestjs/platform-express
- @nestjs/platform-socket.io
- @nestjs/schedule
- @nestjs/testing
- @nestjs/throttler
- @nestjs/websockets
- nodemailer
- openai
- passport
- pdfkit
- pg
- @prisma/adapter-pg
- @prisma/client
- reflect-metadata
- rxjs
- sharp
- socket.io
- @types/jsonwebtoken
- @types/multer
- @types/nodemailer
- @types/uuid
- uuid
- ts-jest
- @types/jest
- @types/node
- typescript-eslint
- auth.entity.ts
- client.entity.ts
- configuration.entity.ts
- file.entity.ts
- property.entity.ts
- user.entity.ts

## God Nodes (most connected - your core abstractions)
1. `PrismaService` - 142 edges
2. `RequirePermission()` - 141 edges
3. `Post` - 64 edges
4. `Req` - 49 edges
5. `CaptureCoreService` - 47 edges
6. `AgentToolsService` - 33 edges
7. `FilesService` - 33 edges
8. `PermissionsGuard` - 32 edges
9. `JwtAuthGuard` - 31 edges
10. `toE164()` - 31 edges

## Surprising Connections (you probably didn't know these)
- `searchByPlace()` --indirect_call--> `row()`  [INFERRED]
  src/agent/place-search.ts → scripts/eval-agent-place.ts
- `setup()` --indirect_call--> `row()`  [INFERRED]
  src/google-calendar/appointment-google-sync.service.spec.ts → scripts/eval-agent-place.ts
- `main()` --calls--> `safeHandoffReply()`  [EXTRACTED]
  scripts/eval-reply-auditor.ts → src/agent/reply-audit.service.ts
- `main()` --calls--> `detectHints()`  [EXTRACTED]
  scripts/eval-reply-auditor.ts → src/agent/reply-validator.ts
- `main()` --calls--> `flattenFacts()`  [EXTRACTED]
  scripts/eval-reply-auditor.ts → src/agent/reply-validator.ts

## Import Cycles
- None detected.

## Communities (224 total, 68 thin omitted)

### Community 0 - "property-alerts.service.ts"
Cohesion: 0.07
Nodes (31): ContactPreferences, POOR_QUALITY, whatsappQualityIsPoor(), ALERT_BUTTONS, AlertFacts, buildAlertFacts(), factsHash(), fallbackAlertText() (+23 more)

### Community 1 - "sale-processes.service.ts"
Cohesion: 0.17
Nodes (9): SaleProcessesController, Body, Controller, Get, Param, Patch, UseGuards, SaleProcessesService (+1 more)

### Community 2 - "ProfilesService"
Cohesion: 0.07
Nodes (28): CreateProfileDto, IsBoolean, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, UpdateProfileDto (+20 more)

### Community 3 - "PrismaService"
Cohesion: 0.13
Nodes (10): CreateNotificationInput, PushPayload, PushSubscriptionInput, config(), pushWorld(), send, VAPID, Injectable (+2 more)

### Community 4 - "leads.service.ts"
Cohesion: 0.16
Nodes (18): ConvertLeadDto, ListLeadsQuery, IsBoolean, IsEmail, IsEnum, IsIn, IsInt, IsISO8601 (+10 more)

### Community 5 - "CreateProcessDto"
Cohesion: 0.08
Nodes (28): CreateProcessDto, ExpenseDto, IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString (+20 more)

### Community 6 - "agent-tools.controller.ts"
Cohesion: 0.20
Nodes (31): AgentBaseDto, AlertsPreferenceDto, AvailabilityDto, BookAppointmentDto, CompanyInfoDto, ContactRestrictionDto, HandoffDto, NotifyAdvisorDto (+23 more)

### Community 7 - "sync-contacts.service.ts"
Cohesion: 0.16
Nodes (9): ParsedContact, ExclusionService, Injectable, hasEnoughDigitsForAi(), SyncContactsService, Injectable, buildCandidateId(), getContactUniqueKey() (+1 more)

### Community 8 - "evolution.processor.ts"
Cohesion: 0.22
Nodes (7): fmt(), norm(), OutreachRepliesService, OutreachReplyKind, lead, makeWorld(), Injectable

### Community 9 - "upload-policy.ts"
Cohesion: 0.24
Nodes (10): AppModule, Module, allowedOrigins(), corsOrigin(), isOriginAllowed(), prod, bootstrap(), parseIntegerMs() (+2 more)

### Community 10 - "permissions.guard.ts"
Cohesion: 0.18
Nodes (14): JwtAuthGuard, Injectable, tmpDir, AuthReq, AuthedRequest, AuthReq, AuthenticatedRequest, PermissionsGuard (+6 more)

### Community 11 - "client-criteria.service.ts"
Cohesion: 0.10
Nodes (24): ClientCriteriaAiService, Inject, Injectable, ClientCriteriaService, ClientSource, criteriaHashOf(), ExtractionSummary, FEATURES (+16 more)

### Community 12 - "app.module.ts"
Cohesion: 0.05
Nodes (67): AdvisorModule, Module, AgentModule, Module, AiModule, Module, AuthModule, Module (+59 more)

### Community 13 - "OpenAiUsageService"
Cohesion: 0.11
Nodes (15): AiController, Body, Controller, Get, Put, Query, UseGuards, costsErrorMessage() (+7 more)

### Community 14 - "criteria-parser.ts"
Cohesion: 0.14
Nodes (30): expandAreaThousands(), HOUSE, LAND, MoneyHit, parseArea(), parseClientCriteria(), parseFeatures(), parseIntent() (+22 more)

### Community 15 - "reply-validator.ts"
Cohesion: 0.11
Nodes (29): AgentIntent, ALLOWED_INTENTS, BOOKING_CLAIMS, BOOKING_INTENTS, bookingIntent(), claimsBooking(), CODE_PATTERNS, CODE_TOKEN (+21 more)

### Community 16 - "CaptureCoreService"
Cohesion: 0.20
Nodes (15): EvolutionMessageDataDto, InboundEvolutionDto, OutboundEvolutionMessageDto, IsBoolean, IsIn, IsInt, IsISO8601, IsOptional (+7 more)

### Community 17 - "agent-calendar.service.ts"
Cohesion: 0.16
Nodes (16): AgentCalendarService, blockedByClient(), Busy, clashes(), ClientPrefs, ecParts(), ecToUtc(), fmt() (+8 more)

### Community 18 - "blacklist.controller.ts"
Cohesion: 0.11
Nodes (17): BlacklistController, Body, Controller, Delete, Get, Param, Patch, UseGuards (+9 more)

### Community 19 - "SyncContactsService"
Cohesion: 0.08
Nodes (8): SyncContactsController, Body, Controller, Delete, Get, Query, UseGuards, GooglePreviewResponse

### Community 20 - "PropertyInterestsController"
Cohesion: 0.08
Nodes (21): IsDateString, CreatePropertyInterestDto, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, UpdatePropertyInterestDto (+13 more)

### Community 21 - "property-description-ai.service.ts"
Cohesion: 0.13
Nodes (21): PROPERTY_DESCRIPTION_SCHEMA, PROPERTY_DESCRIPTION_SYSTEM_PROMPT, PropertyDescriptions, PropertyDescriptionSource, property, SPELLED_NUMBERS, cleanText(), ENUM_LABELS (+13 more)

### Community 22 - "agent-tools.service.ts"
Cohesion: 0.16
Nodes (22): PropertySearchResult, PublicProperty, SaveLeadDataInput, SIMILAR_TYPES, claims, UNAVAILABLE_PROPERTY, appendAssistantNote(), asList() (+14 more)

### Community 23 - "EvolutionApiService"
Cohesion: 0.06
Nodes (32): IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Matches (+24 more)

### Community 24 - "appointment-reminders.service.ts"
Cohesion: 0.08
Nodes (31): AppointmentRemindersService, ApptRow, ReminderRunResult, resolveReminderLine(), baseAppt(), ec(), NOW, WorldOpts (+23 more)

### Community 25 - "chatwoot.processor.ts"
Cohesion: 0.14
Nodes (5): build(), ChatwootProcessor, Injectable, event(), ChatwootEventData

### Community 26 - "shared-post.service.ts"
Cohesion: 0.17
Nodes (17): Candidate, Match, RecentPost, SHARE_TYPES, SharedPost, SharedPostInput, SharedPostService, keys() (+9 more)

### Community 27 - "property-checklist.service.ts"
Cohesion: 0.10
Nodes (18): CHECKLIST_ITEMS, ChecklistItemDefinition, isValidItem(), IsBoolean, IsEnum, IsNotEmpty, IsString, UpdateChecklistItemDto (+10 more)

### Community 28 - "RecommendationsService"
Cohesion: 0.08
Nodes (18): RateMatchDto, IsEnum, IsOptional, IsString, MaxLength, ValidateIf, RecommendationsController, Body (+10 more)

### Community 29 - "N8nClientService"
Cohesion: 0.06
Nodes (18): Inject, N8nClientService, Injectable, ContactGuardService, Injectable, Inject, Optional, Injectable (+10 more)

### Community 30 - "Post"
Cohesion: 0.13
Nodes (24): endOfEcuadorDay(), latest(), LeadFacts, leadTask(), olderThan(), processMovedAt(), ProcessRow, processSummary() (+16 more)

### Community 31 - "AgentToolsService"
Cohesion: 0.20
Nodes (6): AgentToolsService, parseType(), toPublic(), toUnavailable(), Injectable, ConversationClaims

### Community 32 - "appointment-advisor-notices.service.ts"
Cohesion: 0.16
Nodes (6): CaptureCoreService, CLOSED_STAGES, identity, Injectable, EvolutionProcessor, Injectable

### Community 33 - "contact-ai-parser.service.ts"
Cohesion: 0.10
Nodes (10): ContactAiParserService, INTEREST_START_WORDS, RawAiOutput, RawContactInput, joseInput, Inject, Injectable, buildContactParserSystemPrompt() (+2 more)

### Community 34 - "comment.processor.ts"
Cohesion: 0.14
Nodes (10): SocialPostsController, Body, Controller, Delete, Get, Param, Patch, Put (+2 more)

### Community 35 - "match-engine.service.ts"
Cohesion: 0.15
Nodes (16): row(), setup(), criteriaFromRow(), firstAreaInText(), clientMatchHash(), emptySummary(), MatchEngineService, minutesToCenterInText() (+8 more)

### Community 36 - "match-rules.ts"
Cohesion: 0.11
Nodes (23): FEATURE_PATTERNS, SERVICE_PATTERNS, USE_PATTERNS, ClientCriteriaData, ParseResult, PropertyMatchData, evaluateMatch(), LAND_TYPES (+15 more)

### Community 37 - "users.controller.ts"
Cohesion: 0.11
Nodes (19): ChangePasswordDto, IsNotEmpty, IsOptional, IsString, MinLength, CreateUserDto, IsEmail, IsEnum (+11 more)

### Community 38 - "reply-auditor-ai.service.ts"
Cohesion: 0.12
Nodes (10): AiConfig, make(), AUDIT_RULES, AUDIT_SCHEMA, AuditVerdict, HANDOFF_SCHEMA, HandoffMessageInput, ReplyAuditInput (+2 more)

### Community 39 - "recommendations.module.ts"
Cohesion: 0.08
Nodes (26): CreditInstitutionsController, req, Body, Controller, Delete, Get, Param, Patch (+18 more)

### Community 40 - "FilesService"
Cohesion: 0.12
Nodes (11): notDeleted, FilesService, parseIntegerMb(), parseIntegerMs(), Injectable, PublicFilesController, Controller, Get (+3 more)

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
Cohesion: 0.12
Nodes (14): AgentDispatchService, DEBOUNCE_MS, Injectable, conversationSecret(), ConversationTokenGuard, Injectable, signConversationToken(), verifyConversationToken() (+6 more)

### Community 46 - "auth.module.ts"
Cohesion: 0.11
Nodes (10): JwtStrategy, active, config, Injectable, refreshSecret(), SessionClaims, TokensService, TokenSubject (+2 more)

### Community 47 - "GoogleAuthService"
Cohesion: 0.16
Nodes (5): GoogleAuthService, GoogleConnectionState, OAuth2Client, REQUIRED_GOOGLE_SCOPES, Injectable

### Community 48 - "NotificationsController"
Cohesion: 0.20
Nodes (15): computeProgress(), isStageComplete(), MANUAL_STAGES, newSaleProcessCreate, STAGE_FIELDS, STAGE_LABELS, STAGE_ORDER, stageHasData() (+7 more)

### Community 49 - "advisor-calendar-tool.service.ts"
Cohesion: 0.13
Nodes (22): addDays(), AdvisorCalendarService, EC_LOCALE_OPTS, ecDayStartMs(), ecYmd(), hora(), ListCalendarInput, resolveTargetDay() (+14 more)

### Community 50 - "UpdateAgentSettingsDto"
Cohesion: 0.15
Nodes (21): CompanyFaqDto, FAQ_TOPICS, REMINDER_LINES, ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn (+13 more)

### Community 51 - "property-proposal.service.ts"
Cohesion: 0.14
Nodes (13): area(), buildProposalPdf(), COLORS, mapLimit(), money(), parseServices(), PROPERTY_TYPE_LABELS, PropertyProposalService (+5 more)

### Community 52 - "RequirePermission"
Cohesion: 0.14
Nodes (11): Optional, HandoffNoteAiService, IMAGE_SCHEMA, ImageDescription, oneLine(), SUMMARY_SCHEMA, TranscriptLine, Inject (+3 more)

### Community 53 - "clients.service.ts"
Cohesion: 0.11
Nodes (18): N8nCallResult, N8nFlow, AddMessageInput, EnsureLeadInput, PauseReason, STAGE_LABEL, UpsertIdentityInput, chatwootBotPaused() (+10 more)

### Community 54 - "lead-capture.module.ts"
Cohesion: 0.20
Nodes (10): AgentToolsController, blockReasonKey(), Req, silentKey(), Body, Controller, HttpCode, UseGuards (+2 more)

### Community 55 - "lead-followups.service.ts"
Cohesion: 0.11
Nodes (21): AgentSkipReason, DAY_NAMES, ecuadorWallClock(), isWithinSchedule(), toMinutes(), WeeklySchedule, FOLLOWUP_EVENTS, FollowupOpts (+13 more)

### Community 56 - "UsersController"
Cohesion: 0.16
Nodes (8): Body, Controller, Delete, Get, Param, Patch, UseGuards, UsersController

### Community 57 - "reply-audit.service.ts"
Cohesion: 0.13
Nodes (15): allowedHosts(), BLOCK_REASONS, describeBlock(), HandoffContext, NO_ESCALATION, ReplyAuditOutcome, ReplyAuditService, RULE_NAMES (+7 more)

### Community 58 - ".send"
Cohesion: 0.17
Nodes (11): IncomingImagesService, Media, PendingMessage, SUPPORTED, Injectable, captionOf(), clean(), ImageAttachment (+3 more)

### Community 60 - "auth.service.ts"
Cohesion: 0.16
Nodes (13): ForgotPasswordDto, IsEmail, IsNotEmpty, LoginDto, IsNotEmpty, IsString, RefreshTokenDto, IsNotEmpty (+5 more)

### Community 61 - "ClientsService"
Cohesion: 0.14
Nodes (17): GoogleContactSelectionDto, IsArray, IsOptional, IsString, GoogleToDbSyncDto, IsArray, IsBoolean, IsOptional (+9 more)

### Community 62 - "keyword-matcher.service.ts"
Cohesion: 0.17
Nodes (9): containsKeyword(), isLive(), KeywordMatch, KeywordMatcherService, MatchVia, NO_MATCH, normalizeForKeyword(), OFFERABLE_PROPERTY (+1 more)

### Community 63 - "properties.service.ts"
Cohesion: 0.17
Nodes (9): GeneratePropertyDescriptionsDto, IsArray, IsBoolean, IsNumber, IsOptional, IsString, IsUUID, Transform (+1 more)

### Community 64 - "RecommendationNotifierService"
Cohesion: 0.18
Nodes (11): InternalAuthGuard, safeEqual(), guard(), makeConfig(), SECRET, valid(), Inject, Injectable (+3 more)

### Community 65 - "AgentSettingsController"
Cohesion: 0.16
Nodes (11): AgentSettingsController, Body, Controller, Delete, Get, Param, Patch, Query (+3 more)

### Community 66 - ".uploadFile"
Cohesion: 0.19
Nodes (9): FilesController, Body, Controller, Delete, Get, Param, UseGuards, UploadedFile (+1 more)

### Community 67 - "internal-auth.guard.ts"
Cohesion: 0.23
Nodes (4): InboundQueueService, Injectable, IntegrationEventsService, Injectable

### Community 68 - "appointments.service.ts"
Cohesion: 0.15
Nodes (10): Header, LeadsController, Body, Controller, Delete, Get, Param, Patch (+2 more)

### Community 69 - "AppointmentsController"
Cohesion: 0.15
Nodes (9): AppointmentsController, Body, Controller, Delete, Get, Param, Patch, Query (+1 more)

### Community 70 - "SocialPostsController"
Cohesion: 0.32
Nodes (3): AppointmentAdvisorNoticesService, Cron, Injectable

### Community 71 - "Quick Reference"
Cohesion: 0.14
Nodes (21): DEFAULT_PUBLIC_REPLIES, DM_VARIABLES, DmProperty, firstName(), joinList(), m2(), pickVariant(), renderAmbiguousDm() (+13 more)

### Community 72 - "Prisma Database Setup"
Cohesion: 0.11
Nodes (10): Headers, NotificationsController, Body, Controller, Delete, Get, Param, Patch (+2 more)

### Community 73 - "GoogleCalendarService"
Cohesion: 0.23
Nodes (5): AppointmentGoogleSyncService, Cron, Injectable, GoogleCalendarService, Injectable

### Community 74 - "place-search.ts"
Cohesion: 0.21
Nodes (16): GENERIC, inSector(), inText(), PlaceMatch, PlaceSource, placeTokens(), sameCompact(), searchByPlace() (+8 more)

### Community 75 - "ClientsController"
Cohesion: 0.06
Nodes (33): IsDate, ClientsController, Body, Controller, Delete, Get, Param, Patch (+25 more)

### Community 76 - "ConfigurationsService"
Cohesion: 0.11
Nodes (18): ConfigurationsController, Body, Controller, Get, Patch, UseGuards, ConfigurationsService, Injectable (+10 more)

### Community 77 - "DashboardService"
Cohesion: 0.18
Nodes (6): DashboardController, Controller, Get, UseGuards, DashboardService, Injectable

### Community 78 - ".handle"
Cohesion: 0.32
Nodes (7): AuthController, Body, Controller, Get, HttpCode, UseGuards, Throttle

### Community 79 - "lead-capture-internal.controller.ts"
Cohesion: 0.20
Nodes (6): MyWorkController, Controller, Get, UseGuards, MyWorkService, Injectable

### Community 80 - "PropertiesService"
Cohesion: 0.22
Nodes (3): omitUndefined(), PropertiesService, Injectable

### Community 81 - "SocialPostsService"
Cohesion: 0.25
Nodes (3): LeadsService, baseLead, Injectable

### Community 82 - "Quick Reference"
Cohesion: 0.13
Nodes (18): bullcay, Call, Case, CASES, CITIES, client, context(), flow (+10 more)

### Community 83 - "Prisma Database Setup"
Cohesion: 0.27
Nodes (17): CreateSocialPostDto, ListSocialPostsQuery, PropertyKeywordsDto, TestMatchDto, ArrayMaxSize, IsArray, IsBoolean, IsEnum (+9 more)

### Community 84 - "package.json"
Cohesion: 0.12
Nodes (15): Análisis causa raíz (múltiple, 4 issues actuando juntos):, Archivos modificados:, Cómo probar post-fix:, Debug logs:, Estado:, FIX APLICADO (5 pilares):, [FIX-APPLIED] debug-file-upload-stuck-41pct.md, Pilar 1: Vite proxy timeout 20min (+7 more)

### Community 85 - "PropertyDescriptionAiService"
Cohesion: 0.19
Nodes (5): cleanText(), PropertyDescriptionAiService, Inject, Injectable, stringList()

### Community 86 - "whatsapp-lines.controller.ts"
Cohesion: 0.30
Nodes (3): validateDmTemplate(), SocialPostsService, Injectable

### Community 88 - "UpdateAppointmentDto"
Cohesion: 0.22
Nodes (17): AppointmentOutcomeDto, CreateAppointmentDto, ListAppointmentsQuery, IsBoolean, IsEnum, IsIn, IsInt, IsISO8601 (+9 more)

### Community 89 - "lead-reports.service.ts"
Cohesion: 0.18
Nodes (9): LeadReportsController, Controller, Get, Query, UseGuards, LeadReportsService, REACHED_VISIT, REPLIED (+1 more)

### Community 90 - "CreatePropertyDto"
Cohesion: 0.12
Nodes (15): CreatePropertyDto, IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional (+7 more)

### Community 91 - "UpdatePropertyDto"
Cohesion: 0.13
Nodes (15): IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString (+7 more)

### Community 92 - "recommendation-battery.spec.ts"
Cohesion: 0.21
Nodes (12): BATTERY2_CLIENTS, BATTERY2_PROPERTIES, BATTERY_CITIES, BATTERY_CLIENTS, BATTERY_PROPERTIES, BatteryProperty, context, criteriaByClient (+4 more)

### Community 93 - "package.json"
Cohesion: 0.21
Nodes (5): RecomputeSummary, RecommendationNotifierService, Injectable, RecommendationsSchedulerService, Injectable

### Community 94 - "MongoDB Setup"
Cohesion: 0.14
Nodes (13): agendadoOk, busquedaSinResultado, busquedaVendida, Case, CASES, disponibilidad, Expected, faltanDatos (+5 more)

### Community 95 - "property-interests.controller.ts"
Cohesion: 0.24
Nodes (5): ConnectedSocket, NotificationsGateway, Injectable, WebSocketGateway, WebSocketServer

### Community 96 - "eval-reply-auditor.ts"
Cohesion: 0.25
Nodes (4): EmailModule, Module, EmailService, Injectable

### Community 97 - "AdvisorToolsController"
Cohesion: 0.33
Nodes (7): ALLOWED_EXTENSIONS, extensionOf(), IMAGE_TYPES, isImagePath(), OTHER_TYPES, UploadType, uploadTypeOf()

### Community 98 - "advisor-tools.controller.ts"
Cohesion: 0.16
Nodes (17): AdvisorToolsController, Body, Controller, HttpCode, UseGuards, CalendarToolAdvisorDto, ListCalendarAdvisorDto, RegisterClientAdvisorDto (+9 more)

### Community 99 - "configurations.controller.ts"
Cohesion: 0.19
Nodes (11): ALLOWED_FROM, LEAD_OUTCOMES, LeadOutcome, STAGE_FOR, AuthedRequest, LeadOutcomeDto, IsIn, IsOptional (+3 more)

### Community 100 - "InboundQueueService"
Cohesion: 0.15
Nodes (12): 1. Architecture design, 2. Technology Description, 3. Route definitions, 4.1 Authentication API, 4.2 User Management API, 4.3 Property Management API, 4. API definitions, 5. Server architecture diagram (+4 more)

### Community 101 - "PropertyAlertsController"
Cohesion: 0.22
Nodes (9): IsBoolean, IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min, UpdatePaymentMethodDto (+1 more)

### Community 102 - "MongoDB Setup"
Cohesion: 0.19
Nodes (8): AlertRepliesService, AlertReplyKind, AlertReplyResult, ANSWERABLE, OPT_OUT_TEXT, lead, makeWorld(), Injectable

### Community 103 - "build-agents.ts"
Cohesion: 0.17
Nodes (10): 1. Product Overview, 2.1 User Roles, 2.2 Feature Module, 2.3 Page Details, 2. Core Features, 3. Core Process, 4.1 Design Style, 4.2 Page Design Overview (+2 more)

### Community 104 - "MySQL Setup"
Cohesion: 0.27
Nodes (5): main(), ReplyAuditorAiService, withCompletion(), Inject, Injectable

### Community 105 - "jest"
Cohesion: 0.15
Nodes (13): jest, collectCoverageFrom, coverageDirectory, moduleFileExtensions, rootDir, testEnvironment, testRegex, transform (+5 more)

### Community 106 - "scripts"
Cohesion: 0.15
Nodes (13): scripts, build, format, lint, start, start:debug, start:dev, start:prod (+5 more)

### Community 107 - "GoogleContactsService"
Cohesion: 0.30
Nodes (5): GoogleContactsService, people, toGoogleName(), Injectable, normalizeEmail()

### Community 108 - "alert-replies.service.ts"
Cohesion: 0.33
Nodes (6): dayNumber(), DAYS, local(), MONTHS, spokenWhen(), weekday()

### Community 109 - "build-agents.ts"
Cohesion: 0.24
Nodes (4): CommentProcessor, now, property, Injectable

### Community 110 - "MySQL Setup"
Cohesion: 0.25
Nodes (5): LeadCaptureInternalController, Body, Controller, HttpCode, UseGuards

### Community 111 - "Sections"
Cohesion: 0.24
Nodes (6): elapsed(), LeadAttentionAlertsService, Cron, Inject, Injectable, LeadAttention

### Community 112 - "PostgreSQL Setup"
Cohesion: 0.39
Nodes (5): InternalController, Body, Controller, HttpCode, UseGuards

### Community 113 - "Prisma Postgres Setup"
Cohesion: 0.25
Nodes (6): DEFAULT_TIKTOK_REPLIES, DEFAULT_SOURCE, HOSTS, normalizePermalink(), RecentPost, WA_SOURCES

### Community 114 - "SQLite Setup"
Cohesion: 0.33
Nodes (3): bryan-realstate-back, Documentación, graphify

### Community 115 - "human-queue.ts"
Cohesion: 0.17
Nodes (14): prisma, prisma, humanQueueRows(), make(), now, AttentionFacts, AttentionKind, attentionOf() (+6 more)

### Community 116 - "samplingParams"
Cohesion: 0.13
Nodes (12): CriteriaAiInput, CriteriaAiResult, CLIENT_CRITERIA_SCHEMA, CLIENT_CRITERIA_SYSTEM_PROMPT, NULLABLE_NUMBER, STRING_LIST, PropertyAlertMessageAiService, SCHEMA (+4 more)

### Community 118 - "AuthService"
Cohesion: 0.36
Nodes (6): HumanQueueDates, HumanQueueRow, humanQueueState, base, NOT_PENDING, time()

### Community 119 - "internal.controller.ts"
Cohesion: 0.30
Nodes (10): HeartbeatDto, InboundCommentDto, InboundEventDto, IsIn, IsISO8601, IsObject, IsOptional, IsString (+2 more)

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
Cohesion: 0.17
Nodes (4): AppointmentsService, Injectable, LeadOutcomeService, Injectable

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

### Community 148 - "RecommendationsQueueService"
Cohesion: 0.20
Nodes (4): PENDING_STATES, RecommendationJob, RecommendationsQueueService, Injectable

### Community 149 - "NestJS Best Practices"
Cohesion: 0.50
Nodes (3): Lista Negra (Blacklist), Uso desde el panel, Uso desde WhatsApp

### Community 150 - "1. Architecture"
Cohesion: 0.50
Nodes (4): IsDefined, PROFILE_FIELDS, InterestFactDto, IsIn

### Community 153 - "package.json"
Cohesion: 0.29
Nodes (6): author, description, license, name, private, version

### Community 154 - "maps-url.ts"
Cohesion: 0.26
Nodes (7): assertMapsUrl(), fetchMapsUrl(), MAPS_HOST_SUFFIXES, MAPS_HOSTS, propertyModelFields, propertyInclude, publicPropertySelect

### Community 158 - "compilerOptions"
Cohesion: 0.29
Nodes (6): compilerOptions, module, moduleResolution, noImplicitAny, extends, ./tsconfig.json

### Community 160 - "nest-cli.json"
Cohesion: 0.33
Nodes (5): collection, compilerOptions, deleteOutDir, $schema, sourceRoot

### Community 170 - "isFallbackMessage"
Cohesion: 0.80
Nodes (3): fallbackText(), isFallbackMessage(), normalize()

### Community 171 - "SaveBalanceDto"
Cohesion: 0.40
Nodes (4): SaveBalanceDto, IsNumber, Max, Min

### Community 173 - "RedisLifecycle"
Cohesion: 0.40
Nodes (3): RedisLifecycle, Inject, Injectable

### Community 184 - "GoogleAuthCodeDto"
Cohesion: 0.50
Nodes (3): GoogleAuthCodeDto, IsNotEmpty, IsString

### Community 190 - "google-calendar.service.ts"
Cohesion: 0.09
Nodes (15): TYPE_LABEL, googleErrorText(), googleDown, BusyInterval, CalendarEventInput, ACTIVE, APPOINTMENT_OUTCOMES, AppointmentOutcome (+7 more)

### Community 191 - "RangeQuery"
Cohesion: 0.67
Nodes (3): RangeQuery, IsISO8601, IsOptional

### Community 193 - "RedisModule"
Cohesion: 0.16
Nodes (9): InboundHandler, RecordEventInput, RecordEventResult, sanitizePayload(), buildRedisOptions(), REDIS_CLIENT, RedisModule, Global (+1 more)

## Knowledge Gaps
- **533 isolated node(s):** `$schema`, `collection`, `sourceRoot`, `deleteOutDir`, `name` (+528 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **68 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `PrismaService` connect `N8nClientService` to `property-alerts.service.ts`, `sale-processes.service.ts`, `ProfilesService`, `PrismaService`, `CreateProcessDto`, `agent-tools.controller.ts`, `evolution.processor.ts`, `permissions.guard.ts`, `IntegrationsController`, `app.module.ts`, `OpenAiUsageService`, `client-criteria.service.ts`, `CaptureCoreService`, `agent-calendar.service.ts`, `blacklist.controller.ts`, `PropertyInterestsController`, `agent-tools.service.ts`, `appointment-reminders.service.ts`, `shared-post.service.ts`, `maps-url.ts`, `property-checklist.service.ts`, `RecommendationsService`, `Post`, `contact-ai-parser.service.ts`, `match-engine.service.ts`, `users.controller.ts`, `recommendations.module.ts`, `FilesService`, `agent-dispatch.service.ts`, `auth.module.ts`, `GoogleAuthService`, `NotificationsController`, `advisor-calendar-tool.service.ts`, `property-proposal.service.ts`, `RequirePermission`, `clients.service.ts`, `lead-followups.service.ts`, `reply-audit.service.ts`, `.send`, `auth.service.ts`, `ClientsService`, `google-calendar.service.ts`, `keyword-matcher.service.ts`, `AgentSettingsController`, `RedisModule`, `internal-auth.guard.ts`, `Quick Reference`, `GoogleCalendarService`, `ClientsController`, `ConfigurationsService`, `DashboardService`, `lead-capture-internal.controller.ts`, `SocialPostsService`, `PropertyDescriptionAiService`, `whatsapp-lines.controller.ts`, `WhatsappLinesController`, `lead-reports.service.ts`, `property-interests.controller.ts`, `advisor-tools.controller.ts`, `configurations.controller.ts`, `MongoDB Setup`, `MySQL Setup`, `Sections`, `Prisma Postgres Setup`, `human-queue.ts`, `AuthService`, `internal.controller.ts`, `Prisma Postgres Setup`, `EmailService`?**
  _High betweenness centrality (0.283) - this node is a cross-community bridge._
- **Why does `RequirePermission()` connect `permissions.guard.ts` to `property-alerts.service.ts`, `sale-processes.service.ts`, `ProfilesService`, `CreateProcessDto`, `IntegrationsController`, `OpenAiUsageService`, `blacklist.controller.ts`, `SyncContactsService`, `PropertyInterestsController`, `EvolutionApiService`, `2. Dependency Injection`, `property-checklist.service.ts`, `RecommendationsService`, `comment.processor.ts`, `recommendations.module.ts`, `PropertiesController`, `lead-capture.module.ts`, `UsersController`, `AgentSettingsController`, `.uploadFile`, `appointments.service.ts`, `AppointmentsController`, `Prisma Database Setup`, `ClientsController`, `ConfigurationsService`, `DashboardService`, `lead-capture-internal.controller.ts`, `lead-reports.service.ts`, `configurations.controller.ts`?**
  _High betweenness centrality (0.155) - this node is a cross-community bridge._
- **Why does `prisma` connect `human-queue.ts` to `devDependencies`?**
  _High betweenness centrality (0.099) - this node is a cross-community bridge._
- **What connects `$schema`, `collection`, `sourceRoot` to the rest of the system?**
  _533 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `property-alerts.service.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06682692307692308 - nodes in this community are weakly interconnected._
- **Should `ProfilesService` be split into smaller, more focused modules?**
  _Cohesion score 0.07088989441930618 - nodes in this community are weakly interconnected._
- **Should `PrismaService` be split into smaller, more focused modules?**
  _Cohesion score 0.13157894736842105 - nodes in this community are weakly interconnected._