import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { colors, categoryColors, getEfficiencyColor, spacing } from '@/config/theme';
import { managerTeamStyles as styles } from '@/config/styles';
import { CATEGORY_LABELS, TaskCategory, User } from '@/types';
import { listDemoTeam, getTeamEfficiency } from '@/services/processes.service';
import { useProcessesStore } from '@/stores';
import { useAsyncData } from '@/hooks/useApi';

const EMPTY_EFFICIENCY: Record<TaskCategory, number> = { active: 0, reactive: 0, preventive: 0 };

function averageEfficiency(map: Record<TaskCategory, number>): number {
  const values = Object.values(map);
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;
}

export default function TeamScreen() {
  const version = useProcessesStore((state) => state.version);
  const { data: team = [] } = useAsyncData(() => listDemoTeam(), [version]);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>Eficiência da Equipe</Text>
        <Text style={styles.subtitle}>Perfis baseados em tarefas concluídas</Text>
      </View>

      {team.map((member, index) => (
        <TeamMemberCard key={member.id} member={member} index={index} version={version} />
      ))}
    </ScrollView>
  );
}

function TeamMemberCard({
  member,
  index,
  version,
}: {
  member: User;
  index: number;
  version: number;
}) {
  const { data: effMap = EMPTY_EFFICIENCY } = useAsyncData(
    () => getTeamEfficiency(member.id),
    [member.id, version],
  );
  const avg = averageEfficiency(effMap);
  const avgColor = getEfficiencyColor(avg);

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Avatar name={member.name} colorIndex={index} />
        <View style={styles.headerInfo}>
          <View style={styles.headerTop}>
            <Text style={styles.name}>{member.name}</Text>
            <Text style={[styles.avg, { color: avgColor }]}>{avg}%</Text>
          </View>
          <Text style={styles.role}>{member.jobTitle}</Text>
        </View>
      </View>

      <View style={styles.categories}>
        {(Object.keys(effMap) as TaskCategory[]).map((cat) => (
          <View
            key={cat}
            style={[styles.catBox, { backgroundColor: `${categoryColors[cat]}12`, borderColor: `${categoryColors[cat]}30` }]}
          >
            <Text style={[styles.catValue, { color: categoryColors[cat] }]}>{effMap[cat]}%</Text>
            <Text style={styles.catLabel}>{CATEGORY_LABELS[cat]}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
