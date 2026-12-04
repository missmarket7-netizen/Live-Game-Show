# Maroo: مصادر الأصول والتراخيص

هذه الصفحة لا تتضمن نموذج الشخصية Maroo أو أي ملف VRM/GLB. ملف الشخصية يجب أن يختاره المستخدم محليًا. ملفات التتبع المدرجة أدناه نماذج عامة منفصلة من MediaPipe.

## MediaPipe Tasks Vision وملفات النماذج

- مكتبة runtime: [`@mediapipe/tasks-vision@1.2.3`](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.2.3)، Apache-2.0. ملفات JavaScript مجمعة محليًا، وملفات WASM في `wasm/` من هذه الحزمة.
- نماذج MediaPipe مصنفة Apache-2.0 في بطاقات النماذج الرسمية. يطابق build script كل ملف مُنزّل مع SHA-256 المنشور قبل الاحتفاظ به. الروابط ثابتة على إصدار `/1/`:

| الملف | المصدر الرسمي | SHA-256 المعلن |
|---|---|---|
| `models/face_landmarker.task` | [بطاقة Face Landmarker](https://huggingface.co/litert-community/MediaPipe-FaceLandmarker) · [Google Storage /1/](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) | `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` |
| `models/pose_landmarker_lite.task` | [بطاقة Pose Landmarker Lite](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) · [Google Storage /1/](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) | `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a` |
| `models/hand_landmarker.task` | [بطاقة Hand Landmarker Full](https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full) · [Google Storage /1/](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |

## مكتبة عرض VRM

- [`@pixiv/three-vrm@3.6.1`](https://www.npmjs.com/package/@pixiv/three-vrm/v/3.6.1)، MIT؛ نص الترخيص المرفق في `licenses/THREE-VRM-MIT.txt`.
- `three@0.187.0` موجودة أصلًا في المشروع، وترخيصها MIT؛ نص الترخيص المرفق في `licenses/THREE-MIT.txt`.
- نص Apache-2.0 في `licenses/APACHE-2.0.txt`.

يُجمّع `scripts/build-maroo.mjs` runtime من الحزم المثبتة، وينسخ WASM إلى الموقع المحلي. تُعالج إطارات الكاميرا ومستوى الميكروفون داخل المتصفح فقط؛ لا يوجد في واجهة Maroo مسار لرفع الوسائط أو WebSocket.
قد تتضمن مكتبات الطرف الثالث شيفرة قياسات/telemetry؛ تفرض الصفحة CSP مع `connect-src 'self'` لمنع الاتصال بأي أصل خارجي. يسمح ذلك بتحميل ملفات النماذج وWASM المحلية من الأصل نفسه، ولا يعني أن اختبار HTTP وحده أثبت سلوك كل متصفح.
