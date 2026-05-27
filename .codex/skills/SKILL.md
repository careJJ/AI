---
name: ai-image-workflow
description: Use this skill when executing or implementing an AI image generation workflow for cross-border ecommerce products where the target market must follow the country selected in the frontend, not a fixed UK market. Trigger when the user mentions AI作图, 图生文, 文生图, 图片解析JSON, 修改图片, 抠图, 白底图, 去背景, 产品分割, 材质判断, 材质不确定, 反光, 高光, 镜面亮斑, 局部过曝, 环境倒影, 暗部反射, 折射, 防幻觉, 透明玻璃, 水晶, 亚克力, 透明产品, 透明支撑物, 支撑杯, 亚克力支撑架, 拍摄道具, 非卖品道具, 主体补全, in-painting, 金属, 镜面, 玻璃液体, 镂空, 网格, 毛绒, 纺织品, 同色背景, 低对比度, 用户画像, 使用场景, 场景描述, 目标国家, 销售国家, localized ecommerce scene prompts, or asks to run/update the corresponding AI image pipeline.
---

# AI Image Workflow

Use this skill to standardize the AI作图 workflow for the frontend-selected target country.

The target market is always the country currently selected by the frontend form, such as 德国、法国、意大利、西班牙、英国, or any future country added to the UI. Treat the UK only as an example, never as the default unless the selected country is actually 英国/UK.

## Workflow

1. Collect or infer the run context:
   - selected target country/region from the frontend
   - product name/category
   - core functions and selling points
   - expected price band and currency logic for the selected country
   - uploaded product reference images, if relevant
2. For 图生文 stage ①, when an uploaded/generated image needs to be understood or modified, parse it into the strict image JSON schema.
3. For any cutout task, apply this priority order whenever rules conflict: faithful restoration > high-confidence support-prop removal > fixed-size uniform fit > reflection/unknown-material no-hallucination > material-specific edge handling > centering/beautification.
4. For every cutout task, apply the faithful cutout rule first: keep only the product pixels and partial structures already visible in the original image; do not extend, complete, invent, repaint, straighten, symmetrize, or improve the product. Preserve the original crop/framing unless the user explicitly asks for recomposition or a fixed output canvas.
5. If support props, cups, acrylic stands, risers, temporary bases, or non-sale photography props are high-confidence support tools under/behind/inside the product silhouette, treat them as background even when transparent. Keep only the saleable product, remove the props completely, and use minimal in-painting only where the prop occludes the real product bottom.
6. When the user asks for a fixed square output such as 1024x1024, use the square-canvas fit rule after faithful cutout and prop removal: place the complete visible product cutout inside the square by uniform scaling, add pure-white padding, and never crop product pixels.
7. Before choosing material constraints, apply the reflection/unknown-material no-hallucination rule: highlights, glare, overexposure, mirror reflections, dark reflections, color refraction, and unclear low-contrast regions must be preserved conservatively as original pixels, not used as evidence to invent material or product details.
8. Judge the product material and choose the matching material constraint set only to preserve difficult edges, transparency, reflections, holes, fibers, and low-contrast boundaries; material rules must not override faithful restoration, prop removal, fixed-size fitting, or the unknown-material fallback.
9. For standard image-editing cutout tasks, use the product cutout / white-background prompt with strict edge, detail, and color-spill constraints.
10. For transparent glass, crystal, or acrylic product cutouts, use the transparent-material cutout prompt and preserve transparent contours, refraction, highlights, tray edges, and real reflections as foreground unless those details belong to a high-confidence support prop.
11. For metal, glass/liquid, mesh, fur/textile, or low-contrast same-color products, apply the material-specific cutout constraints and 400% quality audit.
12. For 图生文 stage ②, generate audience/persona research for the selected country.
13. For 图生文 stage ③, generate usage scenarios rooted in the selected country's local life, climate, housing, shopping, media, mobility, and cultural habits.
14. For 图生文 stage ④, generate detailed visual scene descriptions localized to the selected country.
15. For 文生图, convert the approved scene description into an image prompt that preserves the product reference image while keeping the selected country's physical environment credible.
16. Before returning or implementing any final prompt, run the logic guardrails:
   - The product must be in a physically plausible location.
   - Powered products must be near a believable power source and wiring route for that country.
   - Indoor-only products must not appear in rain or unsheltered outdoor scenes.
   - Heating/cooling products must sit where that climate and room layout make sense.
   - Homes, offices, streets, sockets, furniture scale, windows, flooring, and retail details must match the selected country.
   - Daily-life props must support the product's actual use rather than decorative fantasy.

## Output Rules

- Write user-facing outputs in Chinese unless the user asks otherwise.
- Always name the selected country near the top of the output.
- Use local currency, cities, climate, housing types, retail platforms, cultural expectations, media channels, and daily routines for the selected country.
- If country-specific current official statistics are unavailable, state that the conclusion is a reasoned inference from known market trends.
- Prefer vivid, commercially useful details over generic marketing language.
- Preserve the required stage structure when generating research reports or prompt blocks.
- When modifying the local AI作图 project, keep these prompts as source-of-truth patterns and do not reintroduce hard-coded UK-only wording.

## Reference

Read `references/prompts.md` when you need the full prompt templates for:

- Stage 1: 图生文，图片解析 JSON，用于修改图片前的结构化理解
- Image edit: 抠图规则总优先级，用于解决真实还原、支撑道具移除、固定尺寸、材质约束和居中美化之间的冲突
- Image edit: 反光/材质不确定区域防幻觉规则，用于防止模型因反光、高光、过曝、低对比或材质不确定而凭空补充细节
- Image edit: 真实还原式抠图防延伸总规则，用于防止抠图时凭空补画、延伸、补全画面外产品结构
- Image edit: 1024x1024 正方形白底适配规则，用于等比缩放抠图主体、完整展示产品并避免裁切
- Image edit: 产品抠图白底图，用于去背景、产品分割、白底主图
- Image edit: 透明玻璃/水晶/亚克力产品抠图白底图，用于保留折射、高光、透明边缘、托盘和真实反射
- Image edit: 抠图材质判断与专项约束，用于金属、玻璃液体、镂空网格、毛绒纺织、同色低对比产品
- Image edit: 支撑道具自动识别、剔除与主体底部补全，用于只保留售卖主体，自动移除支撑杯、亚克力支撑架、临时底座、拍摄道具并修复产品底部
- Stage 2: 图生文，生成目标国家用户画像
- Stage 3: 图生文，生成目标国家使用场景
- Stage 4: 生成目标国家最详细场景描述
- 文生图 prompt assembly
- Physical logic correction and self-audit prompts
