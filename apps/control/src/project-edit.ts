import { projectDocumentSchema } from '@subweave/project';
import { resolveProfile, type ProfileDefinition } from '@subweave/compiler';
import { isMap, isSeq, parseDocument } from 'yaml';

export interface ProjectEdit {
  readonly sourceOrder?: readonly string[];
  readonly addSource?: unknown;
  readonly profileId?: string;
  readonly groupId?: string;
  readonly entity?: {
    readonly collection: string;
    readonly originalId?: string;
    readonly value?: unknown;
    readonly remove?: boolean;
  };
  readonly merge?: unknown;
  readonly outputs?: unknown;
}

/** Edit YAML nodes so comments and unrelated manual edits survive source changes. */
export function editProject(content: string, edit: ProjectEdit) {
  const yaml = parseDocument(content, {
    uniqueKeys: true,
    prettyErrors: false,
  });
  if (yaml.errors.length) throw new Error('配置 YAML 无效');
  const current = projectDocumentSchema.parse(yaml.toJS({ maxAliasCount: 20 }));
  if (edit.merge !== undefined) yaml.set('merge', yaml.createNode(edit.merge));
  if (edit.outputs !== undefined)
    yaml.set('outputs', yaml.createNode(edit.outputs));
  if (edit.entity) {
    const { collection, originalId, value, remove } = edit.entity;
    if (
      ![
        'sources',
        'profiles',
        'assignmentRules',
        'policyGroups',
        'trafficRules',
        'trafficRuleSources',
        'trafficRuleGroups',
        'routingPlans',
        'materials',
      ].includes(collection)
    )
      throw new Error('未知配置分类');
    let list = yaml.get(collection);
    if (!isSeq(list)) {
      yaml.set(collection, yaml.createNode([]));
      list = yaml.get(collection);
    }
    if (!isSeq(list)) throw new Error('配置列表无效');
    const index =
      originalId === undefined
        ? -1
        : list.items.findIndex(
            (item) => isMap(item) && item.get('id') === originalId,
          );
    if (originalId !== undefined && index < 0) throw new Error('配置项不存在');
    if (remove) {
      if (index < 0) throw new Error('请选择待删除配置项');
      list.items.splice(index, 1);
    } else if (index >= 0) list.items[index] = yaml.createNode(value);
    else list.add(yaml.createNode(value));
  }
  const sources = yaml.get('sources');
  if (!isSeq(sources)) throw new Error('信息源必须为列表');
  if (edit.sourceOrder) {
    if (
      edit.sourceOrder.length !== sources.items.length ||
      new Set(edit.sourceOrder).size !== sources.items.length ||
      edit.sourceOrder.some(
        (id) => !current.sources.some((source) => source.id === id),
      )
    )
      throw new Error('信息源顺序必须包含全部 ID，且不能重复');
    const byId = new Map(
      sources.items.filter(isMap).map((source) => [source.get('id'), source]),
    );
    sources.items = edit.sourceOrder.map((id, index) => {
      const source = byId.get(id);
      if (!source) throw new Error('信息源不存在');
      source.set('priority', (sources.items.length - index) * 10);
      return source;
    });
  }
  if (edit.addSource !== undefined) {
    sources.add(yaml.createNode(edit.addSource));
    const updated = projectDocumentSchema.parse(
      yaml.toJS({ maxAliasCount: 20 }),
    );
    const added = updated.sources.at(-1);
    const resolved = resolveProfile(
      edit.profileId ?? current.defaultProfile,
      current.profiles as readonly ProfileDefinition[],
      current.routingPlans,
    );
    if (!added || !resolved.ok) throw new Error('Profile 不存在或继承无效');
    if (!edit.groupId || !resolved.value.policyGroupIds.includes(edit.groupId))
      throw new Error('请选择当前 Profile 中的策略组');
    const profiles = yaml.get('profiles');
    if (!isSeq(profiles)) throw new Error('Profile 列表无效');
    const profile = profiles.items.find(
      (item) => isMap(item) && item.get('id') === resolved.value.id,
    );
    if (!isMap(profile)) throw new Error('Profile 不存在');
    const ruleId = `source-${added.id}`;
    profile.set(
      'sourceIds',
      yaml.createNode({
        operation: 'replace',
        values: [...new Set([...resolved.value.sourceIds, added.id])],
      }),
    );
    profile.set(
      'assignmentRuleIds',
      yaml.createNode({
        operation: 'replace',
        values: [...resolved.value.assignmentRuleIds, ruleId],
      }),
    );
    const rules = yaml.get('assignmentRules');
    const rule = {
      id: ruleId,
      priority: 0,
      matcher: { type: 'source', sourceIds: [added.id] },
      actions: [{ type: 'add-to-group', groupId: edit.groupId }],
      terminal: true,
    };
    if (isSeq(rules)) rules.add(yaml.createNode(rule));
    else yaml.set('assignmentRules', yaml.createNode([rule]));
  }
  const document = projectDocumentSchema.parse(
    yaml.toJS({ maxAliasCount: 20 }),
  );
  return { content: yaml.toString({ lineWidth: 0 }), document };
}
