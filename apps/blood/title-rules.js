/**
 * 亲戚称谓查找表
 *
 * 输入：路径数组（来自 LLM 或关键词解析）
 * 输出：称谓字符串（如"外高祖父"），或 null（无法解析）
 *
 * 导出（不挂 window，由 manifest.js 集成）：
 *   BLOOD_TITLE_RULES.resolveTitle(path, targetGender)  → '外高祖父' || null
 *   BLOOD_TITLE_RULES.colloquial(formal)                → '爷爷' || formal
 */
window.BLOOD_TITLE_RULES = (function () {
  // ===== 辈分深度 → 前缀 =====
  const ANCESTOR_PREFIX = { 1: '', 2: '祖', 3: '曾祖', 4: '高祖' };
  // ===== 性别 → 后缀 =====
  const GENDER_SUFFIX = { male: '父', female: '母' };
  // ===== 口语 vs 书面 =====
  const COLLOQUIAL = {
    '祖父': '爷爷', '祖母': '奶奶', '外祖父': '外公', '外祖母': '外婆',
    '伯父': '伯伯', '叔父': '叔叔', '姑母': '姑姑', '舅父': '舅舅', '姨母': '姨妈',
  };

  function relIs(rel, type) {
    if (rel === type) return true;
    if (rel.startsWith(type + '.')) return true;
    return false;
  }
  function relGender(rel) {
    if (rel === 'father' || relIs(rel, 'brother')) return 'male';
    if (rel === 'mother' || relIs(rel, 'sister')) return 'female';
    if (rel === 'son') return 'male';
    if (rel === 'daughter') return 'female';
    return null;
  }
  function relAge(rel) {
    if (rel.endsWith('.older')) return 'older';
    if (rel.endsWith('.younger')) return 'younger';
    return null;
  }

  // ===== 解析器 1：直系长辈 =====
  function resolveAncestor(path, targetGender) {
    for (const step of path) {
      if (step.rel !== 'father' && step.rel !== 'mother') return null;
    }
    const depth = path.length;
    if (depth === 0 || depth > 4) return null;
    if (depth === 1) return path[0].rel === 'father' ? '父亲' : '母亲';
    const isMaternal = (path[0].rel === 'mother');
    const prefix = ANCESTOR_PREFIX[depth];
    const suffix = GENDER_SUFFIX[targetGender];
    if (!prefix || !suffix) return null;
    return (isMaternal ? '外' : '') + prefix + suffix;
  }

  // ===== 解析器 2：父母的兄弟姐妹 =====
  function resolveParentSibling(path, targetGender) {
    if (path.length !== 2) return null;
    const parentSide = path[0].rel;
    if (parentSide !== 'father' && parentSide !== 'mother') return null;
    const sibRel = path[1].rel;
    const sibGender = relGender(sibRel);
    if (!sibGender || !relAge(sibRel)) return null;
    if (parentSide === 'father') {
      if (sibGender === 'male') return relAge(sibRel) === 'older' ? '伯父' : '叔父';
      return '姑母';
    }
    if (sibGender === 'male') return '舅父';
    return '姨母';
  }

  // ===== 解析器 3：父母的兄弟姐妹的配偶 =====
  function resolveParentSiblingSpouse(path, targetGender) {
    if (path.length !== 3 || path[2].rel !== 'spouse') return null;
    const parentSide = path[0].rel;
    if (parentSide !== 'father' && parentSide !== 'mother') return null;
    const sibRel = path[1].rel;
    const sibGender = relGender(sibRel);
    if (!sibGender || !relAge(sibRel)) return null;
    if (parentSide === 'father') {
      if (sibGender === 'male') return relAge(sibRel) === 'older' ? '伯母' : '婶婶';
      return '姑父';
    }
    if (sibGender === 'male') return '舅妈';
    return '姨父';
  }

  // ===== 解析器 4：自己的兄弟姐妹 =====
  function resolveSibling(path, targetGender) {
    if (path.length !== 1) return null;
    const rel = path[0].rel;
    const gender = relGender(rel);
    const age = relAge(rel);
    if (!gender || !age) return null;
    if (gender === 'male') return age === 'older' ? '哥哥' : '弟弟';
    return age === 'older' ? '姐姐' : '妹妹';
  }

  // ===== 解析器 5：自己的兄弟姐妹的配偶 =====
  function resolveSiblingSpouse(path, targetGender) {
    if (path.length !== 2 || path[1].rel !== 'spouse') return null;
    const sibRel = path[0].rel;
    const gender = relGender(sibRel);
    const age = relAge(sibRel);
    if (!gender || !age) return null;
    if (gender === 'male') return age === 'older' ? '嫂子' : '弟妹';
    return age === 'older' ? '姐夫' : '妹夫';
  }

  // ===== 解析器 6：自己的兄弟姐妹的子女 =====
  function resolveSiblingChild(path, targetGender) {
    if (path.length !== 2) return null;
    const sibGender = relGender(path[0].rel);
    if (!sibGender) return null;
    const childRel = path[1].rel;
    if (childRel !== 'son' && childRel !== 'daughter') return null;
    const isMale = childRel === 'son';
    if (sibGender === 'male') return isMale ? '侄子' : '侄女';
    return isMale ? '外甥' : '外甥女';
  }

  // ===== 解析器 7：父母的兄弟姐妹的子女（堂表）=====
  function resolveCousin(path, targetGender) {
    if (path.length !== 3) return null;
    const parentSide = path[0].rel;
    if (parentSide !== 'father' && parentSide !== 'mother') return null;
    const sibGender = relGender(path[1].rel);
    if (!sibGender || !relAge(path[1].rel)) return null;
    const childRel = path[2].rel;
    if (childRel !== 'son' && childRel !== 'daughter') return null;
    const isMale = childRel === 'son';
    const isTang = (parentSide === 'father' && sibGender === 'male');
    if (isTang) return isMale ? '堂哥' : '堂姐';
    return isMale ? '表哥' : '表姐';
  }

  function resolveTitle(path, targetGender) {
    if (!path || path.length === 0) return null;
    const allAncestor = path.every(s => s.rel === 'father' || s.rel === 'mother');
    if (allAncestor) {
      const t = resolveAncestor(path, targetGender);
      if (t) return t;
    }
    if (path.length === 1) { const t = resolveSibling(path, targetGender); if (t) return t; }
    if (path.length === 2) {
      let t = resolveParentSibling(path, targetGender); if (t) return t;
      if (path[1].rel === 'spouse') { t = resolveSiblingSpouse(path, targetGender); if (t) return t; }
      if (path[1].rel === 'son' || path[1].rel === 'daughter') {
        t = resolveSiblingChild(path, targetGender); if (t) return t;
      }
    }
    if (path.length === 3) {
      if (path[2].rel === 'spouse') { const t = resolveParentSiblingSpouse(path, targetGender); if (t) return t; }
      if (path[2].rel === 'son' || path[2].rel === 'daughter') {
        const t = resolveCousin(path, targetGender); if (t) return t;
      }
    }
    return null;
  }

  function colloquial(formal) {
    if (!formal) return formal;
    return COLLOQUIAL[formal] || formal;
  }

  return { resolveTitle, colloquial };
})();
