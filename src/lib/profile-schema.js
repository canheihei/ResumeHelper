(function initProfileSchema(global) {
  const FIELD_DEFINITIONS = [
    {
      path: "basic.name",
      label: "姓名",
      aliases: ["姓名", "名字", "真实姓名", "中文名", "name", "full name"]
    },
    {
      path: "basic.phone",
      label: "手机号",
      aliases: ["手机号", "手机号码", "联系电话", "电话", "mobile", "phone", "tel"]
    },
    {
      path: "basic.email",
      label: "邮箱",
      aliases: ["邮箱", "电子邮箱", "email", "e-mail", "mail"]
    },
    {
      path: "basic.wechat",
      label: "微信号",
      aliases: ["微信", "微信号", "wechat", "weixin"]
    },
    {
      path: "basic.gender",
      label: "性别",
      aliases: ["性别", "gender", "sex"]
    },
    {
      path: "basic.birthDate",
      label: "出生日期",
      aliases: ["出生日期", "生日", "birth", "date of birth", "dob"]
    },
    {
      path: "basic.politicalStatus",
      label: "政治面貌",
      aliases: ["政治面貌", "党员情况", "political status"]
    },
    {
      path: "location.currentCity",
      label: "当前城市",
      aliases: ["当前城市", "现居城市", "所在城市", "current city", "city"]
    },
    {
      path: "education.school",
      label: "学校",
      aliases: ["学校", "院校", "毕业院校", "学校名称", "university", "college", "school"]
    },
    {
      path: "education.degree",
      label: "学历",
      aliases: ["学历", "学位", "degree", "education", "qualification"]
    },
    {
      path: "education.major",
      label: "专业",
      aliases: ["专业", "major", "specialty", "discipline"]
    },
    {
      path: "education.graduationYear",
      label: "毕业年份",
      aliases: ["毕业年份", "毕业时间", "graduation", "graduation year", "graduation date"]
    },
    {
      path: "job.targetRole",
      label: "目标岗位",
      aliases: ["目标岗位", "应聘岗位", "申请职位", "职位", "岗位", "job title", "position", "role"]
    },
    {
      path: "job.firstChoiceRole",
      label: "第一志愿",
      aliases: ["第一志愿", "第一志愿岗位", "第一志愿职位", "首选岗位", "first choice"]
    },
    {
      path: "job.secondChoiceRole",
      label: "第二志愿",
      aliases: ["第二志愿", "第二志愿岗位", "第二志愿职位", "second choice"]
    },
    {
      path: "job.targetCity",
      label: "意向城市",
      aliases: ["意向城市", "工作地点", "期望城市", "目标城市", "target city", "preferred city", "location"]
    },
    {
      path: "job.expectedSalary",
      label: "期望薪资",
      aliases: ["期望薪资", "薪资", "待遇要求", "salary", "expected salary", "compensation"]
    },
    {
      path: "job.recommenderCode",
      label: "内推码",
      aliases: ["内推码", "推荐码", "推荐人邀请码", "referral code", "recommender code"]
    },
    {
      path: "links.github",
      label: "GitHub",
      aliases: ["github", "代码仓库", "仓库地址"]
    },
    {
      path: "links.portfolio",
      label: "作品集",
      aliases: ["作品集", "个人网站", "主页", "portfolio", "homepage", "website"]
    },
    {
      path: "links.linkedin",
      label: "LinkedIn",
      aliases: ["linkedin"]
    },
    {
      path: "profile.summary",
      label: "自我评价",
      aliases: ["自我评价", "个人简介", "个人优势", "summary", "about me", "profile", "self introduction"]
    },
    {
      path: "profile.skills",
      label: "技能",
      aliases: ["技能", "专业技能", "skills", "tech stack", "technology"]
    },
    {
      path: "profile.projects",
      label: "项目经历",
      aliases: ["项目经历", "项目经验", "projects", "project experience"]
    }
  ];

  const SAMPLE_PROFILE = {
    basic: {
      name: "张三",
      phone: "13800138000",
      email: "zhangsan@example.com",
      wechat: "zhangsan_wechat",
      gender: "男",
      birthDate: "2002-08-15",
      politicalStatus: "共青团员"
    },
    location: {
      currentCity: "上海"
    },
    education: {
      school: "某某大学",
      degree: "本科",
      major: "计算机科学与技术",
      graduationYear: "2027"
    },
    job: {
      targetRole: "前端开发工程师",
      firstChoiceRole: "前端开发工程师",
      secondChoiceRole: "",
      targetCity: "上海",
      expectedSalary: "面议",
      recommenderCode: ""
    },
    links: {
      github: "https://github.com/example",
      portfolio: "https://example.com",
      linkedin: ""
    },
    profile: {
      summary: "有完整项目开发经历，熟悉前端工程化、浏览器扩展开发和数据可视化。",
      skills: "JavaScript / TypeScript / React / Node.js / Chrome Extension",
      projects: "独立完成招聘自动填表插件原型，支持结构化简历存储、字段识别与表单自动填写。"
    }
  };

  function getValueByPath(source, path) {
    return path.split(".").reduce((current, key) => {
      if (current == null) {
        return "";
      }
      return current[key];
    }, source);
  }

  function setValueByPath(target, path, value) {
    const keys = path.split(".");
    let cursor = target;
    keys.forEach((key, index) => {
      if (index === keys.length - 1) {
        cursor[key] = value;
        return;
      }
      if (!cursor[key] || typeof cursor[key] !== "object") {
        cursor[key] = {};
      }
      cursor = cursor[key];
    });
  }

  function normalizeStoredValue(value) {
    if (Array.isArray(value)) {
      return value.join(" / ");
    }
    if (value == null) {
      return "";
    }
    return String(value).trim();
  }

  function listProfileValues(profile) {
    return FIELD_DEFINITIONS.map((field) => ({
      path: field.path,
      label: field.label,
      aliases: field.aliases.slice(),
      value: normalizeStoredValue(getValueByPath(profile, field.path))
    })).filter((item) => item.value);
  }

  function createEmptyProfile() {
    const profile = {};
    FIELD_DEFINITIONS.forEach((field) => setValueByPath(profile, field.path, ""));
    return profile;
  }

  global.ResumeProfileSchema = {
    fieldDefinitions: FIELD_DEFINITIONS,
    sampleProfile: SAMPLE_PROFILE,
    getValueByPath,
    setValueByPath,
    listProfileValues,
    createEmptyProfile
  };
})(window);
