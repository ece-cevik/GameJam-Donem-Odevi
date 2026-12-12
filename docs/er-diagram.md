# ER Diyagramı

Bu diyagram `prisma/schema.prisma` dosyasından `python3 scripts/gen-er.py > docs/er-diagram.mmd` ile üretilir; şema değiştiğinde yeniden üretin. GitHub, Mermaid bloklarını doğrudan çizer.

## Alan grupları

| Alan | Tablolar |
|---|---|
| Kimlik ve yetki | User, Session, AuthToken, EventRole, RateLimit, AuditLog |
| Etkinlik | Event, EventTheme (değişmez sürümler), Faculty, Department |
| Başvuru ve seçim | Application, SelectionCriterion, Review, EmailOutbox, EmailTemplate |
| Eğitim ve ücret | Training, TrainingStaff, TrainingMaterial, TrainingQuestion, TrainingFeedback, Attendance, AttendanceHistory, FeeRate, Payout, PayoutAdjustment |
| Takım ve jam | CreativeInput, TeamGeneration, Team, TeamMember, TeamChange, TeamTask, Devlog, SupportRequest |
| Oyun ve jüri | Game, GameVersion, JuryCriterion, JuryEvaluation, AwardCategory, Award, PublicVote |
| İletişim ve medya | Announcement, AnnouncementRead, Notification, Album, MediaPost, MediaLike, MediaComment, MediaReport, MediaTag |
| Sertifika | CertificateTemplate, Certificate |
| Kaynaklar | Sponsor, BudgetItem, Equipment, MealPlan, OrganizerTask |
| Dosya | FileObject |

## Bütünlüğü koruyan kısıtlar

- `Application`: `(eventId, studentNo)`, `(eventId, userId)`, `(eventId, email)` tekil → mükerrer başvuru veritabanı seviyesinde engellenir.
- `TeamMember (eventId, userId)` tekil → bir kişi aynı etkinlikte iki takımda olamaz.
- `Attendance (trainingId, userId)`, `Payout (trainingId, userId)`, `JuryEvaluation (gameId, juryId)`, `PublicVote (eventId, userId)`, `Certificate.serial` tekil.
- `Payout` ücret oranını **anlık görüntü** olarak saklar; `FeeRate` değişse de geçmiş hakediş değişmez (`supersededAt`).
- `EventTheme` kayıtları güncellenmez, yeni sürüm eklenir; geçmiş etkinlik kendi sürümüyle görüntülenir.

## Tam diyagram

```mermaid
erDiagram
  User {
    String id PK
    String email UK
    String name
    String phone
    String bio
    String passwordHash
    Boolean isActive
    Boolean isSystemAdmin
    Boolean mustChangePassword
    DateTime emailVerifiedAt
    Int failedLogins
    DateTime lockedUntil
    DateTime createdAt
    DateTime updatedAt
  }
  Session {
    String id PK
    String tokenHash UK
    String userId FK
    DateTime createdAt
    DateTime lastSeenAt
    DateTime expiresAt
    DateTime revokedAt
    String ipHash
    String userAgent
  }
  AuthToken {
    String id PK
    enum type
    String tokenHash UK
    String email
    String userId FK
    DateTime expiresAt
    DateTime usedAt
    DateTime createdAt
  }
  EventRole {
    String id PK
    String userId FK
    String eventId FK
    enum role
    DateTime revokedAt
    DateTime createdAt
  }
  RateLimit {
    String key PK
    DateTime windowStart
    Int count
  }
  AuditLog {
    String id PK
    String actorId FK
    String action
    String entityType
    String entityId
    String eventId
    Json meta
    DateTime createdAt
  }
  Event {
    String id PK
    String slug UK
    String name
    Int year
    String description
    String location
    String contactEmail
    String contactPhone
    String rules
    enum status
    DateTime applicationStart
    DateTime applicationEnd
    Int confirmDays
    DateTime trainingStart
    DateTime trainingEnd
    DateTime creativeDeadline
    DateTime jamStart
    DateTime jamEnd
    DateTime themeRevealAt
    String jamTheme
    DateTime resultsAt
    DateTime votingEnd
    Int programmerQuota
    Int designerQuota
    Json config
    Json faq
    String activeThemeId FK
    String copiedFromId
    DateTime createdAt
    DateTime updatedAt
  }
  EventTheme {
    String id PK
    String eventId FK
    Int version
    String primaryColor
    String accentColor
    String bgColor
    String fontFamily
    enum layout
    String logoFileId
    String coverFileId
    String bgFileId
    DateTime createdAt
  }
  Faculty {
    String id PK
    String name UK
    Boolean isActive
  }
  Department {
    String id PK
    String facultyId FK
    String name
    Boolean isActive
  }
  Application {
    String id PK
    String eventId FK
    String userId FK
    String fullName
    String studentNo
    String phone
    String email
    String departmentId FK
    Int classYear
    Decimal gpa
    enum category
    String transcriptFileId
    String github
    String portfolio
    String experience
    String tools
    String motivation
    Json extra
    enum status
    Boolean studentVerified
    Boolean priorRejected
    Json githubData
    DateTime githubFetchedAt
    DateTime inviteExpiresAt
    String decisionReason
    DateTime decidedAt
    DateTime createdAt
    DateTime updatedAt
  }
  SelectionCriterion {
    String id PK
    String eventId FK
    String name
    Int weight
    Int maxScore
    Int order
  }
  Review {
    String id PK
    String applicationId FK
    String reviewerId FK
    Json scores
    Decimal total
    String privateNote
    DateTime updatedAt
  }
  EmailOutbox {
    String id PK
    String to
    String subject
    String html
    String text
    enum status
    Int attempts
    String lastError
    DateTime nextAttemptAt
    DateTime sentAt
    String relatedType
    String relatedId
    DateTime createdAt
  }
  EmailTemplate {
    String key PK
    String subject
    String body
    DateTime updatedAt
  }
  Notification {
    String id PK
    String userId FK
    String title
    String body
    String link
    DateTime readAt
    DateTime createdAt
  }
  Announcement {
    String id PK
    String eventId FK
    String title
    String body
    enum audience
    DateTime publishAt
    Boolean sendEmail
    Boolean dispatched
    String createdById
    DateTime createdAt
  }
  AnnouncementRead {
    String announcementId FK
    String userId
    DateTime readAt
  }
  Training {
    String id PK
    String eventId FK
    String title
    String description
    String location
    DateTime startsAt
    DateTime endsAt
    Int actualMinutes
    DateTime actualApprovedAt
    String actualApprovedBy
    Int qrSecretVersion
    DateTime createdAt
    DateTime updatedAt
  }
  TrainingStaff {
    String trainingId FK
    String userId FK
    enum role
  }
  TrainingMaterial {
    String id PK
    String trainingId FK
    String uploaderId
    String title
    enum type
    String fileId
    String url
    DateTime createdAt
  }
  TrainingQuestion {
    String id PK
    String trainingId FK
    String userId
    String body
    String answer
    String answeredById
    DateTime answeredAt
    DateTime createdAt
  }
  TrainingFeedback {
    String trainingId FK
    String userId
    Int rating
    String comment
  }
  Attendance {
    String id PK
    String trainingId FK
    String userId FK
    enum status
    String method
    DateTime createdAt
    DateTime updatedAt
  }
  AttendanceHistory {
    String id PK
    String attendanceId FK
    enum oldStatus
    enum newStatus
    String actorId
    String reason
    DateTime createdAt
  }
  FeeRate {
    String id PK
    String eventId FK
    enum role
    String userId
    String trainingId
    Decimal hourlyRate
    DateTime createdAt
    DateTime supersededAt
  }
  Payout {
    String id PK
    String eventId FK
    String trainingId FK
    String userId FK
    enum role
    Int approvedMinutes
    Decimal hourlyRate
    Decimal amount
    enum status
    DateTime paidAt
    String paymentNote
    DateTime createdAt
    DateTime updatedAt
  }
  PayoutAdjustment {
    String id PK
    String payoutId FK
    Int oldMinutes
    Int newMinutes
    Decimal oldAmount
    Decimal newAmount
    String reason
    String actorId
    DateTime createdAt
  }
  CreativeInput {
    String id PK
    String eventId FK
    String userId FK
    Json values
    DateTime updatedAt
  }
  TeamGeneration {
    String id PK
    String eventId FK
    String seed
    Json preview
    String createdById
    DateTime committedAt
    String reason
    DateTime createdAt
  }
  Team {
    String id PK
    String eventId FK
    String name
    String bio
    String logoFileId
    String githubRepo
    DateTime createdAt
  }
  TeamMember {
    String id PK
    String teamId FK
    String eventId
    String userId FK
    enum category
    DateTime joinedAt
  }
  TeamChange {
    String id PK
    String teamId FK
    String action
    String userId
    String reason
    String actorId
    DateTime createdAt
  }
  TeamTask {
    String id PK
    String teamId FK
    String title
    enum status
    String assigneeId
    DateTime createdAt
  }
  Devlog {
    String id PK
    String teamId FK
    String authorId
    String title
    String body
    DateTime createdAt
  }
  SupportRequest {
    String id PK
    String teamId FK
    String createdById
    String title
    String body
    enum status
    String assignedToId
    String response
    DateTime createdAt
    DateTime updatedAt
  }
  Game {
    String id PK
    String eventId FK
    String teamId FK
    String slug UK
    String finalVersionId FK
    DateTime publishedAt
    DateTime createdAt
  }
  GameVersion {
    String id PK
    String gameId FK
    Int versionNo
    String title
    String description
    String genre
    String engine
    String technologies
    String coverFileId
    String screenshotIds
    String videoUrl
    String sourceUrl
    String downloadUrl
    String gameFileId
    String html5Entry
    String instructions
    Json memberRoles
    String submittedById
    DateTime createdAt
  }
  JuryCriterion {
    String id PK
    String eventId FK
    String name
    Int minScore
    Int maxScore
    Int weight
    Int order
  }
  JuryEvaluation {
    String id PK
    String gameId FK
    String juryId FK
    Json scores
    String feedback
    enum status
    Decimal weighted
    DateTime submittedAt
    DateTime updatedAt
  }
  AwardCategory {
    String id PK
    String eventId FK
    String name
    enum kind
    String prize
  }
  Award {
    String id PK
    String categoryId FK
    String gameId FK
    Int rank
    Decimal score
  }
  PublicVote {
    String id PK
    String eventId FK
    String gameId FK
    String userId FK
    DateTime createdAt
  }
  Album {
    String id PK
    String eventId FK
    String name
  }
  MediaPost {
    String id PK
    String eventId FK
    String authorId FK
    String albumId FK
    String fileId
    String videoUrl
    String caption
    enum visibility
    enum status
    DateTime createdAt
  }
  MediaLike {
    String postId FK
    String userId
  }
  MediaComment {
    String id PK
    String postId FK
    String authorId
    String body
    DateTime createdAt
  }
  MediaReport {
    String id PK
    String postId FK
    String reporterId
    String reason
    DateTime resolvedAt
    DateTime createdAt
  }
  MediaTag {
    String id PK
    String postId FK
    String userId
    String teamId
  }
  CertificateTemplate {
    String id PK
    String eventId FK
    enum type
    String title
    String body
  }
  Certificate {
    String id PK
    String serial UK
    String eventId FK
    String userId FK
    enum type
    String title
    String body
    DateTime issuedAt
    DateTime revokedAt
    String revokeReason
  }
  Sponsor {
    String id PK
    String eventId FK
    String name
    String url
    String logoFileId
    String tier
    Decimal cashAmount
    String inKind
  }
  BudgetItem {
    String id PK
    String eventId FK
    enum kind
    String category
    Decimal amount
    String description
    DateTime date
    DateTime createdAt
  }
  Equipment {
    String id PK
    String eventId FK
    String name
    String serial
    String assignedTeamId
    String workspace
  }
  MealPlan {
    String id PK
    String eventId FK
    DateTime date
    String meal
    Int headcount
    String note
  }
  OrganizerTask {
    String id PK
    String eventId FK
    String title
    String assigneeId
    enum status
    DateTime createdAt
  }
  FileObject {
    String id PK
    String ownerId FK
    String eventId
    String purpose
    enum visibility
    String storageKey UK
    String originalName
    String mime
    Int size
    String sha256
    DateTime createdAt
  }
  Album ||--o{ MediaPost : "album"
  Announcement ||--o{ AnnouncementRead : "announcement"
  Application ||--o{ Review : "application"
  Attendance ||--o{ AttendanceHistory : "attendance"
  AwardCategory ||--o{ Award : "category"
  Department ||--o{ Application : "department"
  Event ||--o{ Album : "event"
  Event ||--o{ Announcement : "event"
  Event ||--o{ Application : "event"
  Event ||--o{ AwardCategory : "event"
  Event ||--o{ BudgetItem : "event"
  Event ||--o{ Certificate : "event"
  Event ||--o{ CertificateTemplate : "event"
  Event ||--o{ CreativeInput : "event"
  Event ||--o{ Equipment : "event"
  Event ||--o{ EventRole : "event"
  Event ||--o{ EventTheme : "event"
  Event ||--o{ FeeRate : "event"
  Event ||--o{ Game : "event"
  Event ||--o{ JuryCriterion : "event"
  Event ||--o{ MealPlan : "event"
  Event ||--o{ MediaPost : "event"
  Event ||--o{ OrganizerTask : "event"
  Event ||--o{ Payout : "event"
  Event ||--o{ PublicVote : "event"
  Event ||--o{ SelectionCriterion : "event"
  Event ||--o{ Sponsor : "event"
  Event ||--o{ Team : "event"
  Event ||--o{ TeamGeneration : "event"
  Event ||--o{ Training : "event"
  EventTheme ||--o| Event : "activeTheme"
  Faculty ||--o{ Department : "faculty"
  Game ||--o{ Award : "game"
  Game ||--o{ GameVersion : "game"
  Game ||--o{ JuryEvaluation : "game"
  Game ||--o{ PublicVote : "game"
  GameVersion ||--o| Game : "finalVersion"
  MediaPost ||--o{ MediaComment : "post"
  MediaPost ||--o{ MediaLike : "post"
  MediaPost ||--o{ MediaReport : "post"
  MediaPost ||--o{ MediaTag : "post"
  Payout ||--o{ PayoutAdjustment : "payout"
  Team ||--o{ Devlog : "team"
  Team ||--o{ SupportRequest : "team"
  Team ||--o{ TeamChange : "team"
  Team ||--o{ TeamMember : "team"
  Team ||--o{ TeamTask : "team"
  Team ||--o| Game : "team"
  Training ||--o{ Attendance : "training"
  Training ||--o{ Payout : "training"
  Training ||--o{ TrainingFeedback : "training"
  Training ||--o{ TrainingMaterial : "training"
  Training ||--o{ TrainingQuestion : "training"
  Training ||--o{ TrainingStaff : "training"
  User ||--o{ Application : "user"
  User ||--o{ Attendance : "user"
  User ||--o{ AuditLog : "actor"
  User ||--o{ AuthToken : "user"
  User ||--o{ Certificate : "user"
  User ||--o{ CreativeInput : "user"
  User ||--o{ EventRole : "user"
  User ||--o{ FileObject : "owner"
  User ||--o{ JuryEvaluation : "jury"
  User ||--o{ MediaPost : "author"
  User ||--o{ Notification : "user"
  User ||--o{ Payout : "user"
  User ||--o{ PublicVote : "user"
  User ||--o{ Review : "reviewer"
  User ||--o{ Session : "user"
  User ||--o{ TeamMember : "user"
  User ||--o{ TrainingStaff : "user"
```
