# API

Uygulama, ayrı bir REST API yerine **Next.js Server Actions** kullanır: formlar doğrudan sunucu fonksiyonlarını çağırır. Bu yaklaşım, istemciye açık uç nokta yüzeyini küçültür ve Next'in yerleşik `Origin` kontrolüyle CSRF koruması sağlar. Her eylem aynı kalıbı izler:

1. Oturumdan kullanıcıyı al (`requireUser`; ilk girişte parola değiştirme zorunluluğu dahil).
2. Form verisini Zod şemasıyla doğrula.
3. Servis katmanında rol + kaynak sahipliği kontrolü ve iş kuralları.
4. Kritik işlemlerde denetim kaydı.
5. `{ ok, message }` veya `{ ok: false, error, fieldErrors }` dön; iç hata ayrıntısı istemciye gitmez.

## Server Actions

| Dosya | Eylemler | Yetki |
|---|---|---|
| `actions/auth.ts` | loginAction, logoutAction, requestApplicantLinkAction (BAÜN e-postasına tek kullanımlık giriş bağlantısı), consumeApplicantLinkAction, activateAction, changePasswordAction, requestResetAction, resetAction, updateProfileAction, revokeSessionAction | Herkese açık (hız sınırlı) / oturum sahibi |
| `actions/apply.ts` | submitApplicationAction, respondInviteAction, withdrawAction | Doğrulanmış BAÜN e-postalı kullanıcı, yalnızca kendi başvurusu |
| `actions/org.ts` | createEventAction, updateEventAction, setStatusAction, configAction, configFormAction, faqAction, themeAction, activateThemeAction, assignRoleAction, revokeRoleAction, reviewAction, verifyStudentAction, decideAction, autoSelectAction, githubAction, retryEmailAction, emailTemplateAction, facultyAction, toggleDepartmentAction | Organizatör |
| | userActiveAction | Sistem yöneticisi |
| `actions/training.ts` | upsertTrainingAction, setFeeRateAction, adjustPayoutAction, payoutStatusAction, approveDurationAction | Organizatör |
| | addMaterialAction, answerQuestionAction, setAttendanceAction | Eğitime atanmış eğitmen/yardımcı veya organizatör |
| | askQuestionAction, feedbackAction, checkInAction | Katılımcı |
| `actions/team.ts` | previewTeamsAction, commitTeamsAction, moveMemberAction, removeParticipantAction, addToTeamAction | Organizatör |
| | saveCreativeAction, teamProfileAction, addTaskAction, taskStatusAction, devlogAction, supportAction, submitGameAction, finalizeAction | Takım üyesi (aktif katılımcı) |
| | updateSupportAction | Organizatör, eğitmen, yardımcı |
| `actions/jam.ts` | setJamThemeAction, extendJamAction, publishGameAction, juryCriteriaAction, selectionCriteriaAction, publishAwardsAction, awardCategoryAction, specialAwardAction | Organizatör |
| | evaluationAction | Jüri (kendi değerlendirmesi) |
| | voteAction | Doğrulanmış hesap (kendi takımı hariç) |
| `actions/misc.ts` | announcementAction, issueCertsAction, revokeCertAction, certTemplateAction, moderateAction, albumAction, sponsorAction, budgetAction, deleteBudgetAction, equipmentAction, mealAction, orgTaskAction, orgTaskStatusAction | Organizatör |
| | postMediaAction | Organizatör, katılımcı |
| | likeAction, commentAction, reportAction, deletePostAction (kendi gönderisi) | Etkinlik üyeleri |
| | readAnnouncementAction, readNotificationsAction | Oturum sahibi |

## HTTP uç noktaları

| Yöntem ve yol | Açıklama | Yetki |
|---|---|---|
| `GET /dosya/{id}[?indir]` | Yüklenen dosyayı sunar. `nosniff`, sandbox CSP, resim dışı her şey ek olarak indirilir. | Dosya türüne göre: genel görseller herkese; transkript sahibine ve organizatöre; materyal eğitime erişebilenlere |
| `GET /oyna/{jeton}/{yol}` | HTML5 oyun dosyaları. Jeton HMAC imzalı, sürüme bağlı, 6 saat geçerli. Yanıt `CSP: sandbox allow-scripts`. | Jetonu olan (jeton yalnızca yetkili kişilere verilir) |
| `GET /api/qr/{trainingId}` | Süreli yoklama QR'ı (SVG + bitiş zamanı) | Eğitime atanmış personel veya organizatör |
| `GET /api/sertifika/{id}` | Sertifika PDF'i | Sertifika sahibi veya organizatör |
| `GET /api/disa-aktar/{eventId}/{tür}?format=csv\|xlsx\|pdf` | Tür: `applications`, `attendance`, `payouts`, `budget`, `results`. Her çağrı denetim kaydına yazılır. | Organizatör |
| `/dogrula?t=…` | E-postadaki tek kullanımlık giriş bağlantısı. Sayfa açılınca token tüketilmez; kullanıcı butona basınca server action ile tüketilir (bağlantı önizleyicileri token'ı yakmaz). | Bağlantı sahibi |
| `GET /belge-dogrula?no=GJ-YYYY-XXXXXX` | Sertifika geçerlilik sorgusu; iptal edilenler "geçersiz" görünür. | Herkese açık |

Tüm kimlik parametreleri biçim olarak doğrulanır (ör. `^[a-z0-9]{10,40}$`); geçersiz veya yetkisiz istekler 404 döner.
