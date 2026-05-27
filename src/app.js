const { createApp } = Vue;

const audienceSeed = {
  德国: [
    { name: "精打细算家庭", tags: ["耐用", "收纳", "安全", "性价比"], tone: "关注长期使用成本和稳定品质" },
    { name: "城市租住青年", tags: ["小空间", "易安装", "简洁", "可搬迁"], tone: "偏好轻量、可移动和低维护方案" },
    { name: "品质升级用户", tags: ["质感", "低噪", "节能", "设计感"], tone: "愿意为可靠体验和审美一致性付费" }
  ],
  法国: [
    { name: "公寓生活人群", tags: ["美观", "紧凑", "氛围", "多功能"], tone: "看重生活方式表达和空间协调" },
    { name: "家庭改善用户", tags: ["舒适", "亲子", "整洁", "省心"], tone: "倾向购买能提升日常家庭秩序的产品" },
    { name: "礼品购买者", tags: ["体面", "实用", "惊喜", "易上手"], tone: "希望产品有明确场景和送礼价值" }
  ],
  意大利: [
    { name: "阳台庭院用户", tags: ["户外", "社交", "阳光", "耐候"], tone: "喜欢把产品融入家庭聚会和季节性场景" },
    { name: "设计敏感买家", tags: ["线条", "材质", "搭配", "个性"], tone: "在意外观与居家风格是否匹配" },
    { name: "实用主义家庭", tags: ["牢固", "易清洁", "容量", "日常"], tone: "更关注产品是否解决高频生活问题" }
  ],
  西班牙: [
    { name: "家庭休闲用户", tags: ["放松", "聚会", "易维护", "明亮"], tone: "偏好能服务家庭娱乐和周末休闲的场景" },
    { name: "年轻数码用户", tags: ["效率", "便携", "连接", "潮流"], tone: "看重便利、参数和视觉吸引力" },
    { name: "节日采购人群", tags: ["氛围", "礼赠", "布置", "高性价比"], tone: "会围绕季节、节日和活动采购" }
  ],
  英国: [
    { name: "郊区家庭", tags: ["庭院", "储物", "可靠", "雨季"], tone: "关注天气适应性和家庭日常效率" },
    { name: "远程办公者", tags: ["舒适", "整洁", "效率", "安静"], tone: "愿意改善居家办公体验" },
    { name: "首次置家用户", tags: ["基础款", "好安装", "耐看", "预算"], tone: "需要清晰卖点和低决策负担" }
  ]
};

const sceneTemplates = [
  { key: "home", title: "家庭日常", cues: ["客厅", "厨房", "儿童活动区", "周末整理"] },
  { key: "apartment", title: "小户型收纳", cues: ["公寓", "玄关", "卧室角落", "可移动布局"] },
  { key: "outdoor", title: "户外庭院", cues: ["露台", "花园", "傍晚灯光", "朋友小聚"] },
  { key: "work", title: "效率工作", cues: ["家庭办公室", "线缆管理", "自然光", "专注氛围"] },
  { key: "gift", title: "礼品节日", cues: ["节日布置", "包装", "温暖灯光", "惊喜情绪"] }
];

const sampleProducts = [
  "可折叠庭院躺椅",
  "多功能空气炸锅",
  "电动升降桌",
  "车载无线吸尘器",
  "户外储物柜"
];

const pinnedTextModels = [
  { id: "deepseek/deepseek-v4-flash", name: "DeepSeek V4 Flash", supportsImage: false },
  { id: "deepseek/deepseek-v4-flash:free", name: "DeepSeek V4 Flash Free", supportsImage: false },
  { id: "deepseek/deepseek-v4-pro", name: "DeepSeek V4 Pro", supportsImage: false },
  { id: "google/gemini-2.5-flash", name: "Gemini 2.5 Flash", supportsImage: true },
  { id: "google/gemini-2.5-pro", name: "Gemini 2.5 Pro", supportsImage: true },
  { id: "google/gemini-2.5-flash-lite", name: "Gemini 2.5 Flash Lite", supportsImage: true }
];

createApp({
  data() {
    return {
      activeStep: 0,
      currentPage: "generator",
      currentTaskId: "",
      isGenerating: false,
      selectedAudience: 0,
      selectedScene: 0,
      selectedImage: 0,
      form: {
        productName: "可折叠庭院躺椅",
        productInfo: "铝合金框架，五档靠背调节，防水透气面料，适合花园、露台、阳台和露营使用。",
        country: "英国",
        category: "户外 / 庭院",
        priceBand: "中端",
        textModel: "deepseek/deepseek-v4-flash",
        imageModel: "black-forest-labs/flux.2-pro",
        imageSize: "1024x1024",
        imageQuality: "low"
      },
      textModelOptions: [...pinnedTextModels],
      isLoadingTextModels: false,
      editModal: {
        open: false,
        imageIndex: -1,
        historyIndex: -1,
        instruction: "",
        isSubmitting: false,
        error: ""
      },
      cutout: {
        productName: "",
        model: "black-forest-labs/flux.2-pro",
        size: "1024x1024",
        quality: "low",
        previews: [],
        result: null,
        status: "idle",
        error: ""
      },
      previews: [],
      audiences: [],
      scenarios: [],
      detailedPrompts: [],
      generatedImages: [],
      imageTasks: [],
      chat: [
        { role: "system", title: "流程已就绪", text: "等待产品图、产品信息和销售国家。" }
      ]
    };
  },
  computed: {
    steps() {
      return [
        { title: "产品资料", done: this.previews.length > 0 || this.form.productName },
        { title: "用户画像", done: this.audiences.length > 0 },
        { title: "使用场景", done: this.scenarios.length > 0 },
        { title: "场景描述", done: this.detailedPrompts.length > 0 },
        { title: "场景图", done: this.generatedImages.some((item) => item.history?.length) }
      ];
    },
    currentAudience() {
      return this.audiences[this.selectedAudience] || null;
    },
    currentScenario() {
      return this.scenarios[this.selectedScene] || null;
    },
    visibleScenarios() {
      const audienceName = this.currentAudience?.name;
      if (!audienceName) return this.scenarios;
      const matched = this.scenarios
        .map((scene, index) => ({ scene, index }))
        .filter((item) => item.scene.audience === audienceName);
      return matched.length ? matched : this.scenarios.map((scene, index) => ({ scene, index }));
    },
    currentPrompt() {
      return this.cleanDisplayText(this.detailedPrompts[this.selectedScene] || "");
    }
  },
  mounted() {
    this.loadTextModelOptions();
    this.loadImageTasks();
  },
  methods: {
    async loadTextModelOptions() {
      this.isLoadingTextModels = true;
      try {
        const response = await fetch("/api/openrouter-models?input=image&output=text");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const result = await response.json();
        const models = Array.isArray(result.models) ? result.models : [];
        if (models.length) {
          const pinnedIds = new Set(pinnedTextModels.map((model) => model.id));
          this.textModelOptions = [
            ...pinnedTextModels,
            ...models
              .filter((model) => !pinnedIds.has(model.id))
              .map((model) => ({ ...model, supportsImage: true }))
          ];
          const currentExists = this.textModelOptions.some((model) => model.id === this.form.textModel);
          if (!currentExists) {
            const preferred = this.textModelOptions.find((model) => model.id === "deepseek/deepseek-v4-flash")
              || this.textModelOptions.find((model) => model.id === "google/gemini-2.5-flash")
              || this.textModelOptions.find((model) => model.id.includes("gemini") && model.id.includes("flash"))
              || this.textModelOptions[0];
            this.form.textModel = preferred.id;
          }
          this.addChat("system", "OpenRouter 图生文模型", `已加载 ${models.length} 个支持图片输入和文本输出的模型。`);
        }
      } catch (error) {
        this.addChat("assistant", "OpenRouter 模型列表加载失败", `无法读取 OpenRouter 图生文模型列表：${error.message}。已保留本地 Gemini 视觉模型候选。`);
      } finally {
        this.isLoadingTextModels = false;
      }
    },
    useSampleProduct(name) {
      this.form.productName = name;
      const samples = {
        "可折叠庭院躺椅": "铝合金框架，五档靠背调节，防水透气面料，适合花园、露台、阳台和露营使用。",
        "多功能空气炸锅": "大容量可视窗口，低油烹饪，预设菜单，适合家庭晚餐和快速备餐。",
        "电动升降桌": "双电机升降，记忆高度，稳固钢架，适合居家办公和电竞房。",
        "车载无线吸尘器": "轻量无线，强吸力，多个吸头，适合车内缝隙、宠物毛发和旅行清洁。",
        "户外储物柜": "防雨耐晒，分层收纳，可上锁，适合庭院工具、坐垫和泳池用品。"
      };
      this.form.productInfo = samples[name];
      this.addChat("user", "切换产品", `产品名：${name}`);
    },
    async handleFiles(event) {
      const files = Array.from(event.target.files || []).slice(0, 8);
      this.previews = await Promise.all(files.map(async (file) => ({
        name: file.name,
        url: await this.fileToDataUrl(file)
      })));
      this.addChat("user", "上传白底图", `已载入 ${this.previews.length} 张产品图，最后生成的场景图将基于这些白底图保持商品一致性。`);
    },
    async handleCutoutFiles(event) {
      const files = Array.from(event.target.files || []).slice(0, 4);
      this.cutout.previews = await Promise.all(files.map(async (file) => ({
        name: file.name,
        url: await this.fileToDataUrl(file)
      })));
      this.cutout.result = null;
      this.cutout.status = "idle";
      this.cutout.error = "";
      this.addChat("user", "产品抠图上传", `已加载 ${this.cutout.previews.length} 张待抠图产品图。`);
    },
    async generateCutout() {
      if (!this.cutout.previews.length) {
        this.cutout.error = "请先上传需要抠图的产品图片。";
        this.addChat("assistant", "产品抠图", this.cutout.error);
        return;
      }
      this.cutout.status = "loading";
      this.cutout.error = "";
      this.cutout.result = null;
      this.addChat("assistant", "产品抠图", `正在调用 ${this.cutout.model} 生成白底产品图。\n已启用 ai-image-workflow 抠图规则：真实还原、支撑道具高置信移除、固定尺寸等比适配、反光/材质不确定防幻觉。`);
      try {
        const response = await fetch("/api/cutout-product", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: this.cutout.model,
            size: this.cutout.size,
            quality: this.cutout.quality,
            productName: this.cutout.productName || this.form.productName,
            referenceImages: this.cutout.previews.map((item) => item.url)
          })
        });
        const result = await response.json();
        if (!response.ok || !result.image) {
          throw new Error(this.formatImageError(result.error || "产品抠图失败", result.code));
        }
        this.cutout.result = {
          src: result.imageSrc || result.image,
          image: result.image,
          imageFile: result.imageFile || "",
          operationId: result.operationId || "",
          createdAt: new Date().toLocaleString("zh-CN", { hour12: false })
        };
        this.cutout.status = "done";
        this.addChat("assistant", "产品抠图完成", `白底产品图已生成。\n操作ID：${this.cutout.result.operationId || "-"}`);
      } catch (error) {
        this.cutout.status = "error";
        this.cutout.error = error.message;
        this.addChat("assistant", "产品抠图失败", error.message);
      }
    },
    async useCutoutAsReference() {
      if (!this.cutout.result?.src) return;
      const referenceURL = await this.imageURLToDataURL(this.cutout.result.src);
      this.previews = [{
        name: "cutout-white-background.png",
        url: referenceURL
      }];
      this.form.productName = this.form.productName || this.cutout.productName;
      this.currentPage = "generator";
      this.addChat("assistant", "已设为白底图", "抠图结果已放入 AI 场景图生成的产品白底图区域。");
    },
    fileToDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
    },
    async runPipeline() {
      this.isGenerating = true;
      this.audiences = [];
      this.scenarios = [];
      this.detailedPrompts = [];
      this.generatedImages = [];
      this.selectedAudience = 0;
      this.selectedScene = 0;
      this.selectedImage = 0;
      this.activeStep = 1;

      await this.stepDelay("assistant", "DeepSeek：用户画像", `正在调用 ${this.form.textModel} 生成英国市场用户画像报告。`);
      this.audiences = await this.generateAudiencesWithDeepSeek();
      this.addChat("assistant", "画像标签", this.audiences.map((item) => `${item.name}：${item.tags.join("、")}`).join("\n"));

      this.activeStep = 2;
      await this.stepDelay("assistant", "DeepSeek：使用场景", "正在为每一个受众群体分别深挖多个英国本土使用场景。");
      this.scenarios = await this.generateScenariosWithDeepSeek();
      this.selectedScene = this.findFirstSceneIndexForAudience(0);
      this.addChat("assistant", "场景标签", this.scenarios.map((item) => `${item.title}：${item.summary}`).join("\n"));

      this.activeStep = 3;
      await this.stepDelay("assistant", "DeepSeek：详细场景描述", "正在按英国商业摄影提示词生成可直接用于生图的详细视觉描述。");
      this.detailedPrompts = await this.generateDetailedPromptsWithDeepSeek();
      this.addChat("assistant", "详细描述", this.detailedPrompts[0]);

      this.activeStep = 4;
      this.prepareImagePlaceholders();
      this.addChat("assistant", "等待手动生图", "详细场景描述已生成。请选择一个使用场景和生图模型，然后点击“生成选中场景图”。");
      this.isGenerating = false;
    },
    buildAudiences() {
      const base = audienceSeed[this.form.country] || audienceSeed["德国"];
      return base.map((item, index) => ({
        ...item,
        id: `aud-${index}`,
        productFit: `${this.form.productName}适合${item.name}，核心判断来自${this.form.category}品类、${this.form.priceBand}价格带和当地购买偏好。`
      }));
    },
    buildScenarios() {
      return this.audiences.flatMap((audience, audienceIndex) => (
        sceneTemplates.slice(0, 3).map((tpl, sceneIndex) => {
          const cue = tpl.cues[(audienceIndex + sceneIndex) % tpl.cues.length];
          return {
            id: `${audience.id || audienceIndex}-${tpl.key}-${sceneIndex}`,
            title: `${audience.name} · ${tpl.title}`,
            audience: audience.name,
            cue,
            summary: `${this.form.productName}出现在${this.form.country}${cue}场景，突出${audience.tags.slice(0, 3).join("、")}。`,
            tags: [...audience.tags.slice(0, 2), tpl.title, cue]
          };
        })
      ));
    },
    buildPrompt(scene) {
      return `选择“${scene.title}”场景，以“${this.form.productName}”为中心：画面设置在${this.form.country}典型的${scene.cue}空间，产品位于视觉中心偏前三分之一位置，保持结构、材质和功能细节清晰可见；环境包含真实的建筑细节、当地家庭常见的家具尺度、自然生活痕迹和可购买同款产品的可信陈列。光线采用柔和自然光与局部暖光混合，突出${this.form.productInfo}。搭配元素围绕${scene.tags.join("、")}展开，避免杂乱，保留足够留白用于电商平台主图或广告文案。情绪目标是打动${scene.audience}，让画面传达“已经想象到自己正在使用它”的确定感。风格为高端电商生活方式摄影，真实比例，细腻材质，浅景深，8K，photorealistic。`;
    },
    selectedTextModelSupportsImage() {
      const option = this.textModelOptions.find((model) => model.id === this.form.textModel);
      return !option || option.supportsImage !== false;
    },
    preferredVisionTextModel() {
      const current = this.textModelOptions.find((model) => model.id === this.form.textModel);
      if (current && current.supportsImage !== false) return current.id;
      const preferred = this.textModelOptions.find((model) => model.id === "google/gemini-2.5-flash")
        || this.textModelOptions.find((model) => model.supportsImage !== false && model.id.includes("gemini"))
        || this.textModelOptions.find((model) => model.supportsImage !== false);
      return preferred?.id || "google/gemini-2.5-flash";
    },
    async callVisionTextModel(prompt, stage, referenceImages = []) {
      const model = this.preferredVisionTextModel();
      const response = await fetch("/api/generate-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          prompt,
          stage,
          referenceImages
        })
      });
      const result = await response.json();
      if (!response.ok || !result.text) {
        throw new Error(result.error || `HTTP ${response.status}`);
      }
      const text = this.repairMojibake(result.text);
      this.addChat("assistant", stage, this.cleanDisplayText(text).slice(0, 1600));
      return text;
    },
    buildImageJsonPrompt(record, image) {
      return [
        "将图片转换为JSON格式，包括图片大小和详细信息，把JSON里面的英文描述转换成中文。",
        "请只输出一个合法 JSON，不要输出 Markdown 代码块。",
        "JSON 字段建议包含：image_size、main_product、scene、environment、lighting、composition、colors、materials、people_or_props、ecommerce_use、quality_issues、中文详细描述。",
        `产品名称：${this.form.productName || "-"}`,
        `生成尺寸：${record?.size || this.form.imageSize || "-"}`,
        `销售国家：${this.form.country || "-"}`,
        `受众：${image?.audience || record?.audience || "-"}`,
        `场景：${image?.title || record?.sceneTitle || "-"}`
      ].join("\n");
    },
    normalizeImageJsonText(text) {
      const cleaned = String(text || "")
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      const start = cleaned.indexOf("{");
      const end = cleaned.lastIndexOf("}");
      if (start >= 0 && end > start) {
        const candidate = cleaned.slice(start, end + 1);
        try {
          return JSON.stringify(JSON.parse(candidate), null, 2);
        } catch {
          return candidate;
        }
      }
      return cleaned;
    },
    async analyzeGeneratedImage(image, record) {
      if (!record?.src) return;
      record.jsonStatus = "loading";
      record.jsonError = "";
      this.addChat("assistant", "图片JSON分析", `${image.title}\n正在把刚生成的图片转换为中文 JSON 描述。`);
      try {
        const sourceImage = await this.imageURLToDataURL(record.image || record.src);
        const text = await this.callVisionTextModel(
          this.buildImageJsonPrompt(record, image),
          "图片JSON描述",
          [sourceImage]
        );
        record.imageJson = this.normalizeImageJsonText(text);
        record.jsonStatus = "done";
        this.addChat("assistant", "图片JSON已保存", `${image.title}\n已保存到当前图片历史版本，可在卡片中查看。`);
      } catch (error) {
        record.jsonStatus = "error";
        record.jsonError = error.message;
        this.addChat("assistant", "图片JSON分析失败", `${image.title}\n${error.message}`);
      }
    },
    async callTextModel(prompt, stage) {
      const response = await fetch("/api/generate-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.form.textModel,
          prompt,
          stage,
          referenceImages: this.selectedTextModelSupportsImage() ? this.previews.map((item) => item.url) : []
        })
      });
      const result = await response.json();
      if (!response.ok || !result.text) {
        const error = new Error(`OpenRouter / DeepSeek 调用失败。HTTP ${response.status}。${result.error || "接口没有返回文本内容。"}`);
        error.kind = "call";
        error.stage = stage;
        throw error;
      }
      const text = this.repairMojibake(result.text);
      this.addChat("assistant", stage, this.cleanDisplayText(text).slice(0, 1800));
      return text;
    },
    repairMojibake(value) {
      if (typeof value !== "string" || !/[ÃÂâäåèéçæã¦]/.test(value)) return value;
      try {
        let current = value;
        for (let i = 0; i < 3; i += 1) {
          if (!/[ÃÂâäåèéçæã¦]/.test(current)) break;
          const bytes = Uint8Array.from([...current].map((char) => char.charCodeAt(0) & 0xff));
          const fixed = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
          if (fixed === current) break;
          current = fixed;
        }
        return current;
      } catch {
        return value;
      }
    },
    stripMachineJson(value) {
      if (typeof value !== "string") return value;
      const text = value
        .replace(/<JSON>\s*[\s\S]*?\s*<\/JSON>/gi, "")
        .replace(/```json\s*[\s\S]*?```/gi, "")
        .replace(/```\s*[\s\S]*?```/gi, (block) => {
          const inner = block.replace(/^```\w*\s*/i, "").replace(/```\s*$/i, "").trim();
          return this.tryParseJson(inner) ? "" : block;
        })
        .trim();

      if (this.tryParseJson(text)) return "";
      return text
        .replace(/\n\s*json\s*\n\s*[{[]\s*"(audiences|scenarios|prompts)"[\s\S]*$/i, "")
        .replace(/\n\s*[{[]\s*"(audiences|scenarios|prompts)"[\s\S]*$/i, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    },
    cleanDisplayText(value) {
      const cleaned = this.stripMachineJson(this.repairMojibake(value));
      return typeof cleaned === "string" ? cleaned : "";
    },
    tryParseJson(value) {
      if (typeof value !== "string" || !value.trim()) return null;
      try {
        return JSON.parse(value.trim());
      } catch {
        return null;
      }
    },
    extractJsonBlock(text) {
      const repaired = this.repairMojibake(text);
      const match = repaired.match(/<JSON>\s*([\s\S]*?)\s*<\/JSON>/i)
        || repaired.match(/```json\s*([\s\S]*?)\s*```/i);
      if (!match) return this.tryParseJson(repaired);
      try {
        return JSON.parse(match[1]);
      } catch {
        return null;
      }
    },
    makeJsonParseError(stage, text, expectedKey) {
      const preview = this.cleanDisplayText(text).slice(0, 900) || "模型返回内容为空，或只返回了不可展示的机器结构。";
      const error = new Error([
        `${stage} 的模型文本已返回，但 JSON 解析失败。`,
        `期望结构：结尾必须包含可解析的 JSON 区块，且顶层字段必须是 "${expectedKey}" 数组。`,
        "系统已改用本地兜底数据继续流程。",
        `模型返回预览：${preview}`
      ].join("\n"));
      error.kind = "parse";
      error.stage = stage;
      return error;
    },
    fallbackReason(error, fallbackName) {
      const typeText = error?.kind === "call"
        ? "DeepSeek / OpenRouter 调用失败"
        : error?.kind === "parse"
          ? "DeepSeek 返回格式异常，JSON 解析失败"
          : "DeepSeek 结果不可用";
      return [
        `重要：${typeText}，当前正在使用本地兜底${fallbackName}。`,
        `原因：${error?.message || error || "未知错误"}`
      ].join("\n");
    },
    productBrief() {
      return `产品名称/类别：${this.form.productName} / ${this.form.category}
核心功能/卖点：${this.form.productInfo}
预计定价或价格区间：${this.priceText()}
销售国家：${this.form.country}
已上传白底图数量：${this.previews.length} 张`;
    },
    priceText() {
      const map = {
        入门: "约 £20-£45，属于入门到大众市场",
        中端: "约 £45-£120，属于中端市场",
        高端: "约 £120+，属于中高端到高端市场"
      };
      return map[this.form.priceBand] || this.form.priceBand;
    },
    fallbackAudienceReport(error) {
      this.addChat("assistant", "DeepSeek 失败：已使用兜底画像", this.fallbackReason(error, "画像"));
      const base = audienceSeed["英国"];
      return base.map((item, index) => ({
        ...item,
        id: `aud-${index}`,
        productFit: `${this.form.productName}适合${item.name}，重点围绕英国雨季、庭院/公寓生活和可靠耐用诉求展开。`,
        report: `${item.name}：${item.tone}`
      }));
    },
    fallbackScenarios(error) {
      this.addChat("assistant", "DeepSeek 失败：已使用兜底场景", this.fallbackReason(error, "场景"));
      return this.buildScenarios();
    },
    fallbackDetailedPrompts(error) {
      this.addChat("assistant", "DeepSeek 失败：已使用兜底描述", this.fallbackReason(error, "详细描述"));
      return this.scenarios.map((scene) => this.buildPrompt(scene));
    },
    async generateAudiencesWithDeepSeek() {
      try {
        const text = await this.callTextModel(this.buildAudienceAnalysisPrompt(), "用户画像报告");
        const parsed = this.extractJsonBlock(text);
        if (!parsed?.audiences?.length) throw this.makeJsonParseError("用户画像报告", text, "audiences");
        return parsed.audiences.slice(0, 3).map((item, index) => ({
          id: `aud-${index}`,
          name: this.cleanDisplayText(item.name || `英国受众 ${index + 1}`),
          tags: Array.isArray(item.tags) ? item.tags.slice(0, 4).map((tag) => this.cleanDisplayText(tag)) : ["UK", "Persona"],
          tone: this.cleanDisplayText(item.tone || item.summary || "英国本土消费画像"),
          productFit: this.cleanDisplayText(item.productFit || item.summary || ""),
          report: this.cleanDisplayText(item.report || text)
        }));
      } catch (error) {
        return this.fallbackAudienceReport(error);
      }
    },
    async generateScenariosWithDeepSeek() {
      try {
        const text = await this.callTextModel(this.buildScenarioAnalysisPrompt(), "使用场景报告");
        const parsed = this.extractJsonBlock(text);
        if (!parsed?.scenarios?.length) throw this.makeJsonParseError("使用场景报告", text, "scenarios");
        return parsed.scenarios.map((item, index) => ({
          id: `scene-${index}`,
          title: this.cleanDisplayText(item.title || `英国使用场景 ${index + 1}`),
          audience: this.cleanDisplayText(item.audience || this.audiences[index % this.audiences.length]?.name || "核心 Persona"),
          cue: this.cleanDisplayText(item.cue || item.title || "英国本土场景"),
          summary: this.cleanDisplayText(item.summary || item.heroMoment || ""),
          tags: Array.isArray(item.tags) ? item.tags.slice(0, 4).map((tag) => this.cleanDisplayText(tag)) : ["英国", "场景图"],
          script: this.cleanDisplayText(item.script || item.report || text)
        }));
      } catch (error) {
        return this.fallbackScenarios(error);
      }
    },
    findFirstSceneIndexForAudience(audienceIndex) {
      const audienceName = this.audiences[audienceIndex]?.name;
      const index = this.scenarios.findIndex((scene) => scene.audience === audienceName);
      return index >= 0 ? index : 0;
    },
    selectAudience(index) {
      this.selectedAudience = index;
      this.selectedScene = this.findFirstSceneIndexForAudience(index);
    },
    selectScene(index) {
      this.selectedScene = index;
      const audienceIndex = this.audiences.findIndex((audience) => audience.name === this.scenarios[index]?.audience);
      if (audienceIndex >= 0) this.selectedAudience = audienceIndex;
    },
    async generateDetailedPromptsWithDeepSeek() {
      try {
        const text = await this.callTextModel(this.buildDetailedScenePrompt(), "详细场景描述");
        const parsed = this.extractJsonBlock(text);
        if (!parsed?.prompts?.length) throw this.makeJsonParseError("详细场景描述", text, "prompts");
        return this.scenarios.map((scene, index) => this.cleanDisplayText(parsed.prompts[index]?.description || this.buildPrompt(scene)));
      } catch (error) {
        return this.fallbackDetailedPrompts(error);
      }
    },
    buildAudienceAnalysisPrompt() {
      return `# Role
你是一位拥有15年经验的跨国市场调研专家及精益创业专家，尤其精通英国（UK）消费市场、英伦文化、当地用户行为习惯以及人口统计学数据。

# Task
请帮我针对以下产品，进行全方位的英国市场受众分析，并输出一份极其详细的用户画像（Persona）报告。

【产品信息】
- ${this.productBrief()}

# Survey Dimensions & Output Format
请严格按照以下结构撰写调研结果，确保数据和描述符合英国本土的真实情况（如使用英镑£、考虑英国地理分布和文化习惯）：

## 1. 英国宏观受众细分 (Audience Segmentation)
请将潜在受众划分为 2-3 个不同的细分群体，并说明划分逻辑。每个群体需包含：
- 群体标签
- 预估年龄段及性别倾向
- 核心痛点 (Pain Points) 与核心诉求 (Desires)

## 2. 核心用户画像 (The Ideal Persona) - 请具象化一个最主要的典型用户
- 基本信息：姓名（英式名字）、年龄、性别、居住城市、职业、个人月/年收入（英镑）、家庭状态。
- 生活方式与价值观
- 媒体习惯与信息渠道
- 购买决策路径

## 3. 英国本土市场特色与文化避坑指南 (UK Cultural Nuances)
- 英国消费者购买此类产品时的文化心理
- 宣发时不能踩的雷点

## 4. 落地行动建议 (Actionable Insights)
- 最佳推广渠道
- 广告核心文案方向

# Tone & Requirements
请使用专业、数据支撑感强、且兼具商业洞察力的语气。如果缺乏 2026 年最新官方统计数据，请基于英国现有市场趋势合理推论，并注明。

最后必须追加一个可机读 JSON 区块，格式如下：
<JSON>
{"audiences":[{"name":"群体标签","tags":["标签1","标签2","标签3","标签4"],"tone":"一句画像摘要","productFit":"该群体与产品匹配原因","report":"该群体完整描述"}]}
</JSON>`;
    },
    buildScenarioAnalysisPrompt() {
      return `# Role
你是一位精益产品经理（Product Manager）兼资深消费心理学专家，非常熟悉英国用户（UK Consumers）的日常生活轨迹、英伦气候特点以及行为习惯。

# Context & Target Personas
我们已经确立了以下多个核心受众/用户画像。请不要只选择其中一个，而是必须为每一个受众群体分别生成多个适配场景：
${this.audiences.map((item, index) => `Persona ${index + 1}: ${item.name}
${item.report || item.productFit}`).join("\n\n")}

我们的产品是：
${this.productBrief()}

# Task
请针对“每一个用户画像”，分别深度挖掘该产品在英国本土环境下的 3-4 个核心使用场景（Usage Scenarios）。如果有 3 个 Persona，最终应输出约 9-12 个场景。请打破常规，不要只给宽泛词汇，而是按照以下“场景剧本矩阵”的格式逐一深度输出。

非常重要：
- 每个场景必须明确归属到某一个 Persona。
- 不允许只为第一个 Persona 生成场景。
- 不允许将多个 Persona 混成一个泛泛场景。

## 【场景名称】
- 1. 物理环境与上下文 (Environment & Context)
- 2. 行为轨迹剧本 (Behavioral Script)
- 3. 隐性痛点爆发 (Hidden Pain Points)
- 4. 产品的“英雄时刻” (The Hero Product Moment)
- 5. 衍生营销触点 (Marketing Touchpoint)

# Requirements
场景必须具有强烈且真实的“英国本土生活气息”，拒绝通用场景。语气要具象、生动、有画面感，像英剧分镜头脚本。

最后必须追加一个可机读 JSON 区块，格式如下：
<JSON>
{"scenarios":[{"title":"场景名称","audience":"必须填写对应的群体标签，且必须与上方 Persona 名称一致","cue":"地点/时间/天气关键词","summary":"一句场景摘要","tags":["标签1","标签2","标签3","标签4"],"script":"完整场景剧本"}]}
</JSON>`;
    },
    buildDetailedScenePrompt() {
      return `# Role
你是一位享誉国际的顶级商业摄影师和视觉策略专家，尤其擅长为英国中高端消费品牌打造极具电影感和本土文化共鸣的场景广告图片。你也是一位精通英伦美学（UK Aesthetics）的环境设计师。

# Context & Goal
我们需要为以下英国核心受众打造场景图片：
${this.audiences.map((item) => `${item.name}: ${item.productFit}`).join("\n")}

目标产品是：
${this.productBrief()}

候选使用场景：
${this.scenarios.map((item, index) => `${index + 1}. ${item.title}\n${item.script || item.summary}`).join("\n\n")}

# High-Level Description
每张图片都不应该是简单产品展示，而是充满故事感的镜头，必须包含卓越细节：合理的英国环境搭配、关键英伦建筑细节、精准装修氛围和光线、丰富软装搭配元素、点睛装饰，以及能够深深打动英国目标人群的情绪。

# Strict Output Structure
请为每个候选使用场景分别输出极其详尽的视觉描述，且每条都严格包含：
1. 环境与建筑细节 (Environment & Architectural Details)
2. 装修氛围与风格 (Renovation Vibe & Style)
3. 光线设计 (Lighting Design)
4. 核心软装搭配元素 (Key Soft Furnishing Elements)
5. 装饰点缀与道具 (Decor & Props)
6. 目标人群情绪捕捉 (Persona's Emotion & Mood)
7. 产品呈现与“英雄时刻” (Product Presentation & "Hero Moment")

---

# Mandatory Logic Guardrails
你同时是一位拥有严谨逻辑的商业空间设计师和产品合规官。你不仅具备顶级视觉审美，还必须对【物理常识、电力安全、建筑规范、英国生活习惯】保持近乎苛刻的坚持。

在构思每个场景时，必须完成以下“常识自检”，并把结果融入描述：

1. 电力与安装逻辑：
如果产品需要电源、充电、稳定安装、墙面固定或稳定平面，它必须位于合理的、有电源插座或合理安装条件的室内/半室内区域。严禁出现无电源的户外荒野、森林、草地中央、漂浮、悬空或无法安装的位置。

2. 防水与环境匹配：
非户外专用产品严禁出现在雨中、无遮挡露天场所、潮湿草地、泥地或明显不符合产品防水等级的环境。如果产品不是户外专用，只能放在合法、干燥、可高频使用的英国室内生活空间。

3. 热力学与功能逻辑：
取暖、照明、清洁、收纳、运动、家电等产品必须被放在“解决真实问题”的物理位置。例如取暖设备应靠近沙发、床边、寒冷窗下或中央供暖覆盖不足的角落，而不能莫名其妙地出现在走廊尽头、庭院中央或无使用需求的位置。

4. 英国住宅真实性：
场景必须符合英国典型住宅结构，例如 Victorian Terrace、Semi-detached house、Modern Flat、Converted Warehouse Flat 等。描述中应包含真实可信的踢脚线、插座高度、墙面材质、窗户开启方式、暖气片位置、壁炉壁龛、bay window、alcove、skirting board、UK three-pin socket、cable management 等细节。画面必须看起来像不经超现实改装即可实现的英国真实住宅瞬间。

5. 物理连接关系：
请具体描述产品与墙壁、电源插座、地面、边柜、沙发、床、窗户、暖气片或其他家具之间的距离和连接关系。若有电源线，应说明线缆如何被边柜、线槽或家具自然遮挡/管理，不能出现不安全拖线或无来源供电。

6. 功能驱动场景：
不要为了美感牺牲功能逻辑。请从“解决问题”的角度出发：在英国寒冷、潮湿、多雨或空间紧凑的生活环境中，目标用户为什么会在这个具体位置使用该产品？是窗边漏风、开放式客厅局部寒冷、咖啡店排队太长、通勤天气多变、中央供暖无法覆盖角落，还是小户型收纳压力？请基于真实痛点构建画面。

7. 生活真实性审计：
场景不能只有空旷地板和孤立产品。请加入符合英国中产/目标人群生活逻辑的邻近物，例如杂志篮、边几、茶杯、遥控器、羊毛毯、M&S/John Lewis 风格软装、湿伞架、门厅托盘、线缆管理边柜、宠物垫等。辅助元素必须通过“物理邻近性”证明产品正在被正确、合理地使用。

8. 禁止出现：
严禁使用或暗示以下画面逻辑：In the middle of nowhere、Surreal、Floating、Unexpected location、荒郊野岭、无电源户外场景、不合规淋雨场景、产品悬浮、无支撑、无插座供电、取暖设备放在无取暖需求处。

9. 鼓励出现：
Built-in、Proximity to power source、Daily routine、Ergonomically placed、UK three-pin socket、skirting board、cable-managed sideboard、alcove placement、bay window draught、Victorian terrace living room、modern flat open-plan living area。

10. 自检问题：
每个场景在输出前都必须通过这个问题：
“这个场景在英国真实住宅装修规范和用电安全常识下，是否可以不经超现实改装直接实现？如果不能，请修正为 100% 真实可信的英国室内/半室内生活空间。”

所有描述必须确保英国本土化（UK Localized）和中高端（Mid-to-High-end）质感。

最后必须追加一个可机读 JSON 区块，格式如下：
<JSON>
{"prompts":[{"title":"对应场景名称","description":"完整七维度视觉描述，可直接用于生图"}]}
</JSON>`;
    },
    async generateImagesFromPrompts() {
      if (!this.previews.length) {
        this.generatedImages = this.scenarios.map((scene, index) => ({
          id: `img-${index}`,
          title: scene.title,
          audience: scene.audience,
          prompt: this.detailedPrompts[index],
          src: "",
          status: "error",
          quality: "场景图",
          error: "请先上传产品白底图；场景图必须基于白底图生成。",
          history: [],
          activeHistory: -1
        }));
        this.addChat("assistant", "等待白底图", "最后一步已停止：请先在第一步上传产品白底图，系统会把白底图作为商品参考图传给生图模型。");
        return;
      }
      this.addChat("assistant", "文生图", `正在通过 OpenRouter 调用 ${this.form.imageModel}，按每个场景描述生成真实图片。`);
      this.generatedImages = this.scenarios.map((scene, index) => ({
        id: `img-${index}`,
        title: scene.title,
        audience: scene.audience,
        prompt: this.detailedPrompts[index],
        src: "",
        status: "pending",
        quality: "场景图",
        error: "",
        history: [],
        activeHistory: -1
      }));

      for (let index = 0; index < this.generatedImages.length; index += 1) {
        const result = await this.generateOneImage(index);
        if (result?.fatal) {
          this.generatedImages.slice(index + 1).forEach((item) => {
            item.status = "error";
            item.error = "已停止生成：当前 OpenAI 项目触发账单硬额度限制。";
          });
          break;
        }
      }

      const doneCount = this.generatedImages.filter((item) => item.history?.length).length;
      this.addChat("assistant", "图片结果", `已完成 ${doneCount}/${this.generatedImages.length} 张真实场景图。`);
    },
    prepareImagePlaceholders() {
      this.generatedImages = this.scenarios.map((scene, index) => ({
        id: `img-${index}`,
        title: scene.title,
        audience: scene.audience,
        prompt: this.detailedPrompts[index],
        src: "",
        status: "pending",
        quality: "场景图",
        error: "",
        history: [],
        activeHistory: -1
      }));
    },
    async generateSelectedImage() {
      if (!this.detailedPrompts.length || !this.scenarios.length) {
        this.addChat("assistant", "无法生图", "请先完成用户画像、使用场景和详细场景描述生成。");
        return;
      }
      if (!this.previews.length) {
        if (!this.generatedImages.length) this.prepareImagePlaceholders();
        const target = this.generatedImages[this.selectedScene];
        if (target) {
          target.status = "error";
          target.error = "请先上传产品白底图；场景图必须基于白底图生成。";
        }
        this.addChat("assistant", "等待白底图", "请先在第一步上传产品白底图，系统会把白底图作为商品参考图传给生图模型。");
        return;
      }
      if (!this.generatedImages.length) this.prepareImagePlaceholders();
      this.activeStep = 4;
      this.selectedImage = this.selectedScene;
      await this.generateOneImage(this.selectedScene);
    },
    async generateOneImage(index) {
      const image = this.generatedImages[index];
      image.status = "loading";
      this.selectedImage = index;
      this.addChat("assistant", "请求图片模型", `${image.title}\n模型：${this.form.imageModel}\n尺寸：${this.form.imageSize}\n质量：${this.form.imageQuality}\n参考白底图：${this.previews.length} 张`);

      try {
        const response = await fetch("/api/generate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: this.form.imageModel,
            size: this.form.imageSize,
            quality: this.form.imageQuality,
            prompt: image.prompt,
            productName: this.form.productName,
            country: this.form.country,
            category: this.form.category,
            sceneTitle: image.title,
            audience: image.audience,
            referenceImages: this.previews.map((item) => item.url)
          })
        });
        const result = await response.json();
        if (!response.ok || !result.image) {
          const message = result.error || "图片生成失败";
          const error = new Error(this.formatImageError(message, result.code));
          error.code = result.code;
          throw error;
        }
        const record = {
          id: `run-${Date.now()}`,
          src: result.image,
          model: this.form.imageModel,
          size: this.form.imageSize,
          quality: this.form.imageQuality,
          createdAt: new Date().toLocaleString("zh-CN", { hour12: false }),
          prompt: image.prompt,
          imageFile: result.task?.imageFile || "",
          imageSrc: result.task?.imageSrc || result.image,
          image: result.task?.image || result.image,
          sceneTitle: image.title,
          audience: image.audience,
          imageJson: "",
          jsonStatus: "pending",
          jsonError: "",
          editInstruction: "",
          editedFrom: ""
        };
        image.history.unshift(record);
        image.activeHistory = 0;
        image.src = record.src;
        image.status = "done";
        image.error = "";
        this.addChat("assistant", "图片已生成", `${image.title} 已返回图片。\n模型：${record.model}\n历史版本：${image.history.length} 张`);
        await this.analyzeGeneratedImage(image, record);
        return { ok: true };
      } catch (error) {
        image.status = "error";
        image.error = error.message;
        this.addChat("assistant", "图片生成失败", `${image.title}\n${error.message}`);
        return { ok: false, fatal: error.code === "billing_hard_limit_reached" || error.message.includes("账单硬额度") };
      }
    },
    formatImageError(message, code) {
      if (code === "billing_hard_limit_reached" || message.includes("billing_hard_limit_reached")) {
        return "OpenAI 项目已达到账单硬额度限制。请到 OpenAI 控制台提高额度、充值/绑定付款方式，或更换有额度的 API Key。";
      }
      if (code === "insufficient_credits" || message.includes("Insufficient credits") || message.includes("insufficient credits")) {
        return "OpenRouter 余额不足或额度不可用。请到 OpenRouter 充值/检查额度，或更换有额度的 OpenRouter API Key。";
      }
      if (code === "403" || message.includes("not available in your region")) {
        return "该 OpenRouter 模型当前地区不可用。请切换为 black-forest-labs/flux.2-pro，或在 OpenRouter 检查模型地区权限。";
      }
      if (message.includes("does not represent a valid image") || message.includes("invalid_value")) {
        return "参考白底图未被模型识别为有效图片。请重新上传 JPG/PNG/WebP 格式的清晰产品图，或切换回 black-forest-labs/flux.2-pro。";
      }
      if (message.includes("Provider returned error")) {
        return `OpenRouter 供应商返回错误：${message}`;
      }
      if (message.includes("model")) {
        return `图片模型参数错误：${message}`;
      }
      return message;
    },
    async loadImageTasks() {
      try {
        const response = await fetch("/api/product-tasks");
        if (!response.ok) return;
        const result = await response.json();
        this.imageTasks = Array.isArray(result.tasks) ? result.tasks : [];
      } catch {
        this.imageTasks = [];
      }
    },
    buildTaskImages() {
      return this.generatedImages.flatMap((image) => (
        (image.history || []).map((record) => ({
          id: record.id,
          name: `${this.form.productName || "未命名产品"} ${record.createdAt || ""}`.trim(),
          productName: this.form.productName || "未命名产品",
          taskTime: record.createdAt || "",
          createdAt: record.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          model: record.model || this.form.imageModel,
          size: record.size || this.form.imageSize,
          quality: record.quality || this.form.imageQuality,
          country: this.form.country,
          category: this.form.category,
          sceneTitle: image.title,
          audience: image.audience,
          prompt: record.prompt || image.prompt,
          image: record.image || record.src,
          imageFile: record.imageFile || "",
          imageSrc: record.imageSrc || record.src,
          imageJson: record.imageJson || "",
          jsonStatus: record.jsonStatus || "",
          jsonError: record.jsonError || "",
          editInstruction: record.editInstruction || "",
          editedFrom: record.editedFrom || "",
          referenceImageCount: this.previews.length,
          referenceImageFiles: [],
          operationId: record.id
        }))
      ));
    },
    async saveCurrentProductTask(includeReferences = false) {
      try {
        const response = await fetch("/api/product-tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: this.currentTaskId,
            productName: this.form.productName,
            productInfo: this.form.productInfo,
            country: this.form.country,
            category: this.form.category,
            priceBand: this.form.priceBand,
            textModel: this.form.textModel,
            imageModel: this.form.imageModel,
            imageSize: this.form.imageSize,
            imageQuality: this.form.imageQuality,
            referenceImages: includeReferences ? this.previews.map((item) => item.url) : [],
            audiences: this.audiences,
            scenarios: this.scenarios,
            detailedPrompts: this.detailedPrompts,
            images: this.buildTaskImages()
          })
        });
        if (!response.ok) return null;
        const result = await response.json();
        if (result.task?.id) {
          this.currentTaskId = result.task.id;
          this.imageTasks = [result.task, ...this.imageTasks.filter((task) => task.id !== result.task.id)].slice(0, 60);
        }
        return result.task || null;
      } catch {
        return null;
      }
    },
    async saveTaskAndOpenList() {
      const task = await this.saveCurrentProductTask(true);
      if (task) {
        this.addChat("assistant", "任务已保存", `${task.name || task.productName}\n已保存当前产品资料、受众、场景、详细描述和图片历史。`);
        await this.loadImageTasks();
        this.currentPage = "tasks";
      } else {
        this.addChat("assistant", "保存失败", "当前任务未能保存，请检查本地服务是否正常运行。");
      }
    },
    async openImageTask(task) {
      try {
        const response = await fetch(`/api/product-tasks?id=${encodeURIComponent(task.id)}`);
        if (!response.ok) throw new Error("读取历史任务失败");
        const result = await response.json();
        const detail = result.task || task;
        const refs = Array.isArray(result.referenceImages) ? result.referenceImages : [];
        this.currentTaskId = detail.id || "";
        this.form.productName = detail.productName || this.form.productName;
        this.form.productInfo = detail.productInfo || this.form.productInfo;
        this.form.country = detail.country || this.form.country;
        this.form.category = detail.category || this.form.category;
        this.form.priceBand = detail.priceBand || this.form.priceBand;
        this.form.textModel = detail.textModel || this.form.textModel;
        this.form.imageModel = detail.imageModel || this.form.imageModel;
        this.form.imageSize = detail.imageSize || this.form.imageSize;
        this.form.imageQuality = detail.imageQuality || this.form.imageQuality;

        this.previews = refs.map((item, index) => ({
          name: item.name || `reference-${index + 1}`,
          url: item.url
        }));
        this.audiences = Array.isArray(detail.audiences) ? detail.audiences : [];
        this.scenarios = Array.isArray(detail.scenarios) ? detail.scenarios : [];
        this.detailedPrompts = Array.isArray(detail.detailedPrompts) ? detail.detailedPrompts : [];
        this.prepareImagePlaceholders();
        (detail.images || []).forEach((history) => {
          const sceneIndex = this.generatedImages.findIndex((image) => image.title === history.sceneTitle);
          const target = this.generatedImages[sceneIndex >= 0 ? sceneIndex : 0];
          if (!target) return;
          const record = {
            id: history.id,
            src: history.imageSrc || history.image,
            image: history.image || history.imageSrc,
            model: history.model,
            size: history.size,
            quality: history.quality,
            createdAt: history.taskTime || history.createdAt,
            prompt: history.prompt || target.prompt,
            imageFile: history.imageFile || "",
            imageSrc: history.imageSrc || history.image,
            imageJson: history.imageJson || "",
            jsonStatus: history.jsonStatus || (history.imageJson ? "done" : "pending"),
            jsonError: history.jsonError || "",
            editInstruction: history.editInstruction || "",
            editedFrom: history.editedFrom || ""
          };
          target.history.unshift(record);
          target.activeHistory = 0;
          target.src = record.src;
          target.status = "done";
        });

        this.selectedAudience = 0;
        this.selectedScene = 0;
        this.selectedImage = 0;
        this.activeStep = 4;
        this.currentPage = "generator";
        this.addChat("assistant", "打开历史任务", `${detail.name || detail.productName}\n已恢复完整产品任务，可继续切换模型重新生图。`);
        if (!this.previews.length) {
          this.addChat("assistant", "缺少参考图", "该历史任务没有可恢复的白底参考图，继续生图前需要重新上传白底图。");
        }
      } catch (error) {
        this.addChat("assistant", "打开历史任务失败", error.message);
      }
    },
    addChat(role, title, text) {
      const safeText = this.cleanDisplayText(text) || "已收到结构化结果，页面已解析展示。";
      this.chat.unshift({
        role,
        title: this.cleanDisplayText(title),
        text: safeText
      });
    },
    stepDelay(role, title, text) {
      this.addChat(role, title, text);
      return new Promise((resolve) => setTimeout(resolve, 450));
    },
    copyPrompt() {
      const text = this.currentPrompt;
      if (!text) return;
      navigator.clipboard?.writeText(text);
      this.addChat("user", "复制提示词", "当前场景描述已复制到剪贴板。");
    },
    regenerateImage(index) {
      this.selectedScene = index;
      this.selectedImage = index;
      this.generateSelectedImage();
    },
    selectHistory(imageIndex, historyIndex) {
      const image = this.generatedImages[imageIndex];
      const record = image?.history?.[historyIndex];
      if (!image || !record) return;
      image.activeHistory = historyIndex;
      image.src = record.src;
      this.selectedImage = imageIndex;
    },
    activeImageRecord(image) {
      if (!image?.history?.length) return null;
      const index = image.activeHistory >= 0 ? image.activeHistory : 0;
      return image.history[index] || image.history[0];
    },
    async imageURLToDataURL(url) {
      if (!url || url.startsWith("data:") || url.startsWith("http://") || url.startsWith("https://")) return url;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`读取本地图片失败：HTTP ${response.status}`);
      const blob = await response.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    },
    openEditModal(imageIndex) {
      const image = this.generatedImages[imageIndex];
      const record = this.activeImageRecord(image);
      if (!image || !record) return;
      this.editModal = {
        open: true,
        imageIndex,
        historyIndex: image.activeHistory >= 0 ? image.activeHistory : 0,
        instruction: "",
        isSubmitting: false,
        error: ""
      };
      if (!record.imageJson && record.jsonStatus !== "loading") {
        this.analyzeGeneratedImage(image, record);
      }
    },
    closeEditModal() {
      if (this.editModal.isSubmitting) return;
      this.editModal.open = false;
      this.editModal.error = "";
    },
    async confirmEditImage() {
      const image = this.generatedImages[this.editModal.imageIndex];
      const record = image?.history?.[this.editModal.historyIndex];
      const instruction = this.editModal.instruction.trim();
      if (!image || !record) return;
      if (!instruction) {
        this.editModal.error = "请输入要修改的内容。";
        return;
      }
      this.editModal.isSubmitting = true;
      this.editModal.error = "";
      image.status = "loading";
      try {
        const sourceImage = await this.imageURLToDataURL(record.image || record.src);
        const editPrompt = [
          "基于上传的原图进行局部或整体修改，保留原图中的核心产品、构图逻辑、画面比例和电商场景真实感。",
          "用户修改要求：",
          instruction,
          "原图JSON描述：",
          record.imageJson || "暂无JSON描述，请直接根据原图内容和用户修改要求处理。",
          "输出仍然是一张真实可信的电商生活方式场景图，不要生成拼贴、文字水印或多图网格。"
        ].join("\n");
        const response = await fetch("/api/generate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: this.form.imageModel,
            size: this.form.imageSize,
            quality: this.form.imageQuality,
            prompt: editPrompt,
            productName: this.form.productName,
            country: this.form.country,
            category: this.form.category,
            sceneTitle: image.title,
            audience: image.audience,
            referenceImages: [sourceImage]
          })
        });
        const result = await response.json();
        if (!response.ok || !result.image) {
          throw new Error(this.formatImageError(result.error || "修图失败", result.code));
        }
        const newRecord = {
          id: `edit-${Date.now()}`,
          src: result.image,
          image: result.task?.image || result.image,
          model: this.form.imageModel,
          size: this.form.imageSize,
          quality: this.form.imageQuality,
          createdAt: new Date().toLocaleString("zh-CN", { hour12: false }),
          prompt: editPrompt,
          imageFile: result.task?.imageFile || "",
          imageSrc: result.task?.imageSrc || result.image,
          sceneTitle: image.title,
          audience: image.audience,
          imageJson: "",
          jsonStatus: "pending",
          jsonError: "",
          editInstruction: instruction,
          editedFrom: record.id
        };
        image.history.unshift(newRecord);
        image.activeHistory = 0;
        image.src = newRecord.src;
        image.status = "done";
        image.error = "";
        this.addChat("assistant", "图片修改完成", `${image.title}\n旧图已保留，新图已作为新的历史版本保存。`);
        this.editModal.open = false;
        await this.analyzeGeneratedImage(image, newRecord);
      } catch (error) {
        image.status = "error";
        image.error = error.message;
        this.editModal.error = error.message;
        this.addChat("assistant", "图片修改失败", `${image?.title || ""}\n${error.message}`);
      } finally {
        this.editModal.isSubmitting = false;
      }
    },
    switchPage(page) {
      this.currentPage = page;
      if (page === "tasks") this.loadImageTasks();
    },
    startNewTask() {
      this.currentTaskId = "";
      this.currentPage = "generator";
      this.activeStep = 0;
      this.selectedAudience = 0;
      this.selectedScene = 0;
      this.selectedImage = 0;
      this.isGenerating = false;
      this.form = {
        productName: "",
        productInfo: "",
        country: "英国",
        category: "",
        priceBand: "中端",
        textModel: "deepseek/deepseek-v4-flash",
        imageModel: "black-forest-labs/flux.2-pro",
        imageSize: "1024x1024",
        imageQuality: "low"
      };
      this.previews = [];
      this.audiences = [];
      this.scenarios = [];
      this.detailedPrompts = [];
      this.generatedImages = [];
      this.chat = [
        { role: "system", title: "新任务已就绪", text: "请上传新的产品白底图并填写产品资料。" }
      ];
    }
  },
  template: `
    <main class="shell">
      <header class="erp-header">
        <div class="brand-mark">
          <span class="brand-icon">AI</span>
          <strong>臻亿ERP</strong>
        </div>
        <nav class="module-nav" aria-label="模块">
          <button>工作台</button>
          <button class="active">产品</button>
          <button>上架</button>
          <button>库存</button>
          <button>供应链</button>
          <button>销售</button>
          <button>统计</button>
          <button>知识库</button>
        </nav>
        <div class="header-actions">
          <button>常用工具</button>
          <button>AI生图</button>
        </div>
      </header>

      <aside class="erp-sidebar">
        <div class="side-section open">
          <button
            :class="['side-link', { active: currentPage === 'cutout' }]"
            @click="switchPage('cutout')"
          >
            产品抠图
          </button>
          <button class="side-title">产品库</button>
          <button
            :class="['side-link', { active: currentPage === 'generator' }]"
            @click="switchPage('generator')"
          >
            AI场景图生成
          </button>
          <button
            :class="['side-link', { active: currentPage === 'tasks' }]"
            @click="switchPage('tasks')"
          >
            AI作图列表
          </button>
          <button class="side-link">产品列表</button>
          <button class="side-link">SPU列表</button>
          <button class="side-link">导入产品</button>
          <button class="side-link">产品标签</button>
          <button class="side-link">产品规格</button>
          <button class="side-link">产品映射</button>
        </div>
        <div class="side-section">
          <button class="side-title">产品分类</button>
          <button class="side-title">配件捆绑管理</button>
          <button class="side-title">产品素材</button>
          <button class="side-title">产品品牌</button>
          <button class="side-title">新品开发</button>
          <button class="side-title">样品管理</button>
        </div>
      </aside>

      <section v-if="currentPage === 'generator'" class="workspace">
        <header class="topbar">
          <div>
            <p class="eyebrow">产品 / AI场景图生成</p>
            <h1>欧洲站场景图生成工作台</h1>
          </div>
          <div class="topbar-actions">
            <button @click="switchPage('tasks')">AI作图列表</button>
            <button @click="startNewTask">新建任务</button>
            <button @click="saveTaskAndOpenList">保存</button>
            <button class="primary-action" :disabled="isGenerating" @click="runPipeline">
              <span>{{ isGenerating ? '生成中' : '开始生成' }}</span>
            </button>
          </div>
        </header>

        <nav class="steps" aria-label="流程">
          <button
            v-for="(step, index) in steps"
            :key="step.title"
            :class="['step', { active: activeStep === index, done: step.done }]"
            @click="activeStep = index"
          >
            <span>{{ index + 1 }}</span>
            {{ step.title }}
          </button>
        </nav>

        <section class="content-grid">
          <aside class="input-panel">
            <div class="panel-head">
              <h2>产品资料</h2>
              <span>{{ previews.length || 0 }} 图</span>
            </div>
            <label class="upload-box">
              <input type="file" accept="image/*" multiple @change="handleFiles" />
              <strong>上传白底图</strong>
              <span>最多 8 张</span>
            </label>
            <div v-if="previews.length" class="preview-grid">
              <img v-for="item in previews" :key="item.url" :src="item.url" :alt="item.name" />
            </div>
            <div v-else class="empty-preview">
              <div class="product-shape"></div>
            </div>

            <div class="quick-row">
              <button v-for="name in sampleProducts" :key="name" @click="useSampleProduct(name)">{{ name }}</button>
            </div>

            <label>
              <span>产品名</span>
              <input v-model="form.productName" />
            </label>
            <label>
              <span>大致信息</span>
              <textarea v-model="form.productInfo" rows="5"></textarea>
            </label>
            <div class="field-row">
              <label>
                <span>销售国家</span>
                <select v-model="form.country">
                  <option>德国</option>
                  <option>法国</option>
                  <option>意大利</option>
                  <option>西班牙</option>
                  <option>英国</option>
                </select>
              </label>
              <label>
                <span>价格带</span>
                <select v-model="form.priceBand">
                  <option>入门</option>
                  <option>中端</option>
                  <option>高端</option>
                </select>
              </label>
            </div>
            <label>
              <span>类目</span>
              <input v-model="form.category" />
            </label>

            <div class="model-settings">
              <h3>OpenRouter 文本模型</h3>
              <label>
                <span>图生文模型</span>
                <select v-model="form.textModel">
                  <option
                    v-for="model in textModelOptions"
                    :key="model.id"
                    :value="model.id"
                  >
                    {{ model.id }}{{ model.name ? ' · ' + model.name : '' }}
                  </option>
                </select>
                <small v-if="isLoadingTextModels">正在加载 OpenRouter 图生文模型...</small>
              </label>
              <h3>OpenRouter 图片模型</h3>
              <label>
                <span>模型</span>
                <select v-model="form.imageModel">
                  <option>black-forest-labs/flux.2-pro</option>
                  <option>black-forest-labs/flux.2-flex</option>
                  <option>sourceful/riverflow-v2-standard-preview</option>
                  <option>recraft/recraft-v4.1</option>
                  <option>openai/gpt-5-image-mini</option>
                  <option>openai/gpt-5-image</option>
                  <option>openai/gpt-5.4-image-2</option>
                  <option>google/gemini-3.1-flash-image-preview</option>
                  <option>google/gemini-2.5-flash-image</option>
                </select>
              </label>
              <div class="field-row">
                <label>
                  <span>尺寸</span>
                  <select v-model="form.imageSize">
                    <option>1024x1024</option>
                    <option>1536x1024</option>
                    <option>1024x1536</option>
                  </select>
                </label>
                <label>
                  <span>质量</span>
                  <select v-model="form.imageQuality">
                    <option value="low">low</option>
                    <option value="medium">medium</option>
                    <option value="high">high</option>
                  </select>
                </label>
              </div>
            </div>
          </aside>

          <section class="main-panel">
            <div class="section-title">
              <h2>生成结果</h2>
              <span>{{ form.country }} · {{ form.category }}</span>
            </div>

            <div class="audience-strip">
              <button
                v-for="(audience, index) in audiences"
                :key="audience.id"
                :class="{ selected: selectedAudience === index }"
                @click="selectAudience(index)"
              >
                <strong>{{ audience.name }}</strong>
                <span>{{ audience.tags.join(' / ') }}</span>
              </button>
              <div v-if="!audiences.length" class="placeholder-line">用户画像标签</div>
            </div>

            <article v-if="currentAudience" class="insight-card">
              <div>
                <p class="eyebrow">Audience</p>
                <h3>{{ currentAudience.name }}</h3>
              </div>
              <p>{{ currentAudience.tone }}</p>
              <p>{{ currentAudience.productFit }}</p>
            </article>

            <div class="scene-layout">
              <div class="scene-list">
                <button
                  v-for="item in visibleScenarios"
                  :key="item.scene.id"
                  :class="{ selected: selectedScene === item.index }"
                  @click="selectScene(item.index)"
                >
                  <strong>{{ item.scene.title }}</strong>
                  <span>{{ item.scene.summary }}</span>
                </button>
                <div v-if="!scenarios.length" class="placeholder-block">使用场景标签</div>
              </div>

              <div class="prompt-panel">
                <div class="panel-head">
                  <h3>详细场景描述</h3>
                  <button @click="copyPrompt" :disabled="!currentPrompt">复制</button>
                </div>
                <p>{{ currentPrompt || '等待生成场景描述。' }}</p>
              </div>
            </div>

            <div class="image-board">
              <div class="manual-generate-bar">
                <div>
                  <strong>手动生图</strong>
                  <span>当前场景：{{ currentScenario?.title || '等待选择场景' }} · 模型：{{ form.imageModel }}</span>
                </div>
                <button
                  class="primary-action"
                  :disabled="isGenerating || !detailedPrompts.length"
                  @click="generateSelectedImage"
                >
                  生成选中场景图
                </button>
              </div>
              <article
                v-for="(image, index) in generatedImages"
                :key="image.id"
                :class="['image-card', { selected: selectedImage === index }]"
                @click="selectedImage = index"
              >
                <div class="scene-art real-image">
                  <img v-if="image.src" :src="image.src" :alt="image.title" />
                  <div v-else class="image-state">
                    <strong v-if="image.status === 'loading'">生成中</strong>
                    <strong v-else-if="image.status === 'error'">生成失败</strong>
                    <strong v-else>等待生成</strong>
                    <span>{{ image.error || image.quality }}</span>
                  </div>
                </div>
                <div class="image-meta">
                  <strong>{{ image.title }}</strong>
                  <span>{{ image.audience }} · {{ image.quality }} · 历史 {{ image.history?.length || 0 }} 张</span>
                  <div v-if="image.history?.length" class="history-strip">
                    <button
                      v-for="(record, historyIndex) in image.history"
                      :key="record.id"
                      :class="{ active: image.activeHistory === historyIndex }"
                      :title="record.model + ' · ' + record.createdAt"
                      @click.stop="selectHistory(index, historyIndex)"
                    >
                      <img :src="record.src" :alt="record.model" />
                      <span>{{ historyIndex + 1 }}</span>
                    </button>
                  </div>
                  <div v-if="image.history?.length" class="history-meta">
                    <span>{{ image.history[image.activeHistory]?.model }}</span>
                    <span>{{ image.history[image.activeHistory]?.createdAt }}</span>
                  </div>
                  <details v-if="image.history?.length" class="image-json-box">
                    <summary>
                      图片JSON
                      <span v-if="activeImageRecord(image)?.jsonStatus === 'loading'">分析中</span>
                      <span v-else-if="activeImageRecord(image)?.jsonStatus === 'error'">失败</span>
                      <span v-else-if="activeImageRecord(image)?.imageJson">已生成</span>
                    </summary>
                    <pre>{{ activeImageRecord(image)?.imageJson || activeImageRecord(image)?.jsonError || '等待图片JSON分析结果。' }}</pre>
                  </details>
                  <button :disabled="image.status === 'loading'" @click.stop="regenerateImage(index)">
                    {{ image.history?.length ? '再生成一张' : '生成场景图' }}
                  </button>
                  <button
                    v-if="image.history?.length"
                    :disabled="image.status === 'loading'"
                    @click.stop="openEditModal(index)"
                  >
                    修改图片
                  </button>
                </div>
              </article>
              <div v-if="!generatedImages.length" class="placeholder-block wide">真实场景图候选区</div>
            </div>

          </section>
        </section>
      </section>

      <section v-else-if="currentPage === 'tasks'" class="workspace">
        <header class="topbar">
          <div>
            <p class="eyebrow">产品 / AI作图列表</p>
            <h1>AI作图任务列表</h1>
          </div>
          <div class="topbar-actions">
            <button class="primary-action" @click="startNewTask">新建作图任务</button>
            <button @click="loadImageTasks">刷新列表</button>
          </div>
        </header>

        <section class="list-page-panel">
          <div class="section-title">
            <h2>历史生图任务</h2>
            <span>{{ imageTasks.length }} 个任务</span>
          </div>
          <div v-if="imageTasks.length" class="task-list task-list-page">
            <article
              v-for="task in imageTasks"
              :key="task.id"
              class="task-card"
              @click="openImageTask(task)"
            >
              <img v-if="task.images?.[0]?.imageSrc || task.images?.[0]?.image" :src="task.images[0].imageSrc || task.images[0].image" :alt="task.name" />
              <div v-else class="task-thumb">产品任务</div>
              <div>
                <strong>{{ task.name }}</strong>
                <span>{{ task.productName }} · {{ task.country || '-' }} / {{ task.category || '-' }}</span>
                <span>{{ task.audiences?.length || 0 }} 个受众 · {{ task.scenarios?.length || 0 }} 个场景 · {{ task.images?.length || 0 }} 张图</span>
                <span>{{ task.imageModel || '-' }} · {{ task.imageSize || '-' }} · {{ task.imageQuality || '-' }}</span>
                <span>{{ task.country || '-' }} / {{ task.category || '-' }}</span>
                <button @click.stop="openImageTask(task)">查看详情</button>
              </div>
            </article>
          </div>
          <div v-else class="placeholder-block wide">暂无历史生图任务</div>
        </section>
      </section>

      <section v-else class="workspace">
        <header class="topbar">
          <div>
            <p class="eyebrow">产品 / 产品抠图</p>
            <h1>产品抠图白底图工作台</h1>
          </div>
          <div class="topbar-actions">
            <button @click="switchPage('generator')">返回AI场景图生成</button>
            <button class="primary-action" :disabled="cutout.status === 'loading'" @click="generateCutout">
              {{ cutout.status === 'loading' ? '抠图中...' : '开始抠图' }}
            </button>
          </div>
        </header>

        <section class="cutout-workspace">
          <aside class="cutout-panel">
            <div class="panel-head">
              <h2>上传产品图</h2>
              <span>{{ cutout.previews.length || 0 }} 图</span>
            </div>
            <label class="upload-box">
              <input type="file" multiple accept="image/*" @change="handleCutoutFiles" />
              <strong>上传待抠图图片</strong>
              <span>最多 4 张</span>
            </label>
            <div class="thumb-grid" v-if="cutout.previews.length">
              <img v-for="item in cutout.previews" :key="item.name" :src="item.url" :alt="item.name" />
            </div>
            <label>
              <span>产品名</span>
              <input v-model="cutout.productName" placeholder="可选，用于保存和提示词" />
            </label>
            <div class="model-settings">
              <h3>抠图模型</h3>
              <label>
                <span>模型</span>
                <select v-model="cutout.model">
                  <option>black-forest-labs/flux.2-pro</option>
                  <option>black-forest-labs/flux.2-flex</option>
                  <option>sourceful/riverflow-v2-standard-preview</option>
                  <option>recraft/recraft-v4.1</option>
                  <option>openai/gpt-5-image-mini</option>
                  <option>openai/gpt-5-image</option>
                  <option>openai/gpt-5.4-image-2</option>
                  <option>google/gemini-3.1-flash-image-preview</option>
                  <option>google/gemini-2.5-flash-image</option>
                </select>
              </label>
              <div class="field-row">
                <label>
                  <span>尺寸</span>
                  <select v-model="cutout.size">
                    <option>1024x1024</option>
                    <option>1536x1024</option>
                    <option>1024x1536</option>
                  </select>
                </label>
                <label>
                  <span>质量</span>
                  <select v-model="cutout.quality">
                    <option value="low">low</option>
                    <option value="medium">medium</option>
                    <option value="high">high</option>
                  </select>
                </label>
              </div>
            </div>
          </aside>

          <section class="cutout-result">
            <div class="section-title">
              <h2>白底图结果</h2>
              <span>{{ cutout.status }}</span>
            </div>
            <div class="cutout-canvas">
              <img v-if="cutout.result?.src" :src="cutout.result.src" alt="抠图白底结果" />
              <div v-else class="image-state">
                <strong v-if="cutout.status === 'loading'">正在抠图</strong>
                <strong v-else-if="cutout.status === 'error'">抠图失败</strong>
                <strong v-else>等待抠图</strong>
                <span>{{ cutout.error || '上传产品图后点击开始抠图，生成可用于产品编辑的白底图。' }}</span>
              </div>
            </div>
            <div v-if="cutout.result" class="cutout-actions">
              <span>{{ cutout.result.createdAt }} · {{ cutout.result.operationId }}</span>
              <button @click="useCutoutAsReference">设为场景图白底图</button>
            </div>
          </section>
        </section>
      </section>

      <div v-if="editModal.open" class="edit-modal-backdrop" @click.self="closeEditModal">
        <section class="edit-modal">
          <header>
            <div>
              <p class="eyebrow">AI 修图</p>
              <h2>{{ generatedImages[editModal.imageIndex]?.title || '修改图片' }}</h2>
            </div>
            <button @click="closeEditModal" :disabled="editModal.isSubmitting">关闭</button>
          </header>
          <div class="edit-modal-grid">
            <div class="edit-preview">
              <h3>原图</h3>
              <img
                v-if="generatedImages[editModal.imageIndex]?.history?.[editModal.historyIndex]?.src"
                :src="generatedImages[editModal.imageIndex].history[editModal.historyIndex].src"
                alt="原图"
              />
            </div>
            <div class="edit-json">
              <h3>图片JSON</h3>
              <pre>{{ generatedImages[editModal.imageIndex]?.history?.[editModal.historyIndex]?.imageJson || generatedImages[editModal.imageIndex]?.history?.[editModal.historyIndex]?.jsonError || '等待图片JSON分析结果。' }}</pre>
            </div>
            <div class="edit-instruction">
              <h3>修改要求</h3>
              <textarea
                v-model="editModal.instruction"
                rows="14"
                placeholder="例如：把背景换成英国冬季客厅，保留产品角度和材质，让灯光更温暖。"
              ></textarea>
              <p v-if="editModal.error">{{ editModal.error }}</p>
              <button class="primary-action" :disabled="editModal.isSubmitting" @click="confirmEditImage">
                {{ editModal.isSubmitting ? '修改中...' : '确认修改' }}
              </button>
            </div>
          </div>
        </section>
      </div>

      <aside class="chat-panel">
        <div class="panel-head">
          <h2>生成对话</h2>
          <span>{{ chat.length }}</span>
        </div>
        <div class="chat-list">
          <article v-for="(item, index) in chat" :key="index" :class="['chat-item', item.role]">
            <span>{{ item.role }}</span>
            <strong>{{ item.title }}</strong>
            <p>{{ item.text }}</p>
          </article>
        </div>
      </aside>
    </main>
  `
}).mount("#app");
