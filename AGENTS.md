# تعليمات Codex لمشروع LOQMA

## قبل البدء

- اقرأ `CLAUDE.md` كاملًا قبل تنفيذ أي مهمة، والتزم بتعليماته؛ فهو المرجع الأساسي لقواعد المشروع وقراراته. اقرأ `README.md` لفهم المشروع وإعداداته.
- اقرأ `DESIGN.md` إن كان موجودًا، واتبع متطلباته لتصميم الواجهة وتقسيم الملفات والمسؤوليات. إذا لم يكن موجودًا، فلا تفترض محتواه؛ راجع التوثيق المتاح، مثل `docs/architecture.md`، والبنية الفعلية.
- افحص حالة Git والملفات ذات الصلة وملفات `AGENTS.md` الأقرب إلى مكان التغيير قبل التحرير.

## التقنية والبنية

- اعمل داخل المشروع الحالي فقط، والتزم بالتقنيات والإصدارات والإعدادات الموجودة فعليًا. الواجهة الحالية مبنية بـ Next.js App Router وReact وTypeScript؛ والخلفية المنفصلة تستخدم Express. لا تستبدل التقنية أو تنشئ تطبيقًا أو بنية موازية.
- حافظ على حدود المسؤوليات وتقسيم الملفات المعتمدين في مستند التصميم إن وُجد، وإلا فاتبع التوثيق والبنية القائمة. من ذلك أن منطق API وقواعد العمل والوصول إلى قاعدة البيانات تخص الخلفية، وأن استدعاءات الواجهة تمر عبر عميل API المركزي الموجود.
- احترم ملكية الملفات والأجزاء بين المطورين. لا تعدّل عمل مطور آخر أو ملفات مشتركة يملكها دون التنسيق معه والاتفاق على التغيير.
- اعمل على فرع مخصص، ولا تعدّل فرع `main` مباشرة. لا تنفّذ `git commit` أو `git push` إلا بطلب صريح.
- حافظ على الملفات الموجودة. لا تحذف ملفًا أو تستبدله إلا بعد التحقق من الضرورة والنطاق، وبما يتوافق مع طلب المستخدم.

## الواجهة وواجهات API

- اجعل واجهات المستخدم بالعربية واتجاهها RTL، وفق `CLAUDE.md` و`DESIGN.md` إن وُجد، مع الحفاظ على سهولة الوصول والتصميم المتجاوب.
- لا تخترع نقاط API أو عقودًا أو وظائف غير موجودة في الخلفية، ولا تعرض بيانات مختلقة على أنها حقيقية. افحص مسارات الخلفية والعقود المتاحة قبل ربط الواجهة بها.

## التحقق والتسليم

- بعد التعديل، راجع diff وحالة Git للتأكد من اقتصار التغييرات على المطلوب وعدم تضمّنها أسرارًا أو ملفات غير مقصودة.
- شغّل فحوصات المشروع المناسبة للتغيير، مثل build أو typecheck، باستخدام scripts المعرفة فعليًا في ملفات `package.json`. اذكر نتائج الفحوصات بدقة، ولا تدّعِ نجاح فحص لم يُنفّذ.

## Project Technology Stack

- Frontend framework: Next.js App Router.
- UI library: React.
- Language: TypeScript.
- Styling: CSS Modules and shared CSS tokens in `frontend/src/styles/`.
- Backend: separate Express API; use the centralized frontend API client.

Use Next.js App Router conventions. Do not introduce Vite or React Router, rebuild the application from scratch, or create a parallel app. Keep Server Components by default and add `"use client"` only where browser APIs or interactivity require it. Check existing dependencies and local framework documentation before adding libraries.

Respect FE1, FE2, and Backend ownership. Do not change another team's feature logic or backend/database files unless necessary and coordinated. Preserve security, performance, accessibility, and existing routes. Do not push or merge without an explicit request.
