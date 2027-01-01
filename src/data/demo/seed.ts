import type { AcademyState, Activity, ActivityQuestion } from '../../types/domain'

const demoQuestions: ActivityQuestion[] = [
  {
    id: 'tool',
    prompt: 'Qual ferramenta de segurança gerou este evento?',
    points: 0.5,
    criteria: ['Identifica Sophos XDR com base nos campos do evento.'],
  },
  {
    id: 'device',
    prompt: 'Qual é o equipamento associado ao evento?',
    points: 0.5,
    criteria: ['Identifica o hostname fictício ENG-WKS-014.'],
  },
  {
    id: 'operating-system',
    prompt: 'Qual sistema operacional está registrado?',
    points: 0.5,
    criteria: ['Identifica Windows 11 Enterprise.'],
  },
  {
    id: 'user',
    prompt: 'Qual usuário estava associado à sessão?',
    points: 0.5,
    criteria: ['Identifica o usuário fictício academy\\ana.silva.'],
  },
  {
    id: 'ip-addresses',
    prompt: 'Quais endereços IP aparecem como origem e destino?',
    points: 0.5,
    criteria: ['Distingue o IP privado de origem do endereço de destino documentacional.'],
  },
  {
    id: 'date-time',
    prompt: 'Em que data e horário o evento ocorreu? Informe o fuso apresentado.',
    points: 0.5,
    criteria: ['Informa a data e o timestamp UTC presentes no registro.'],
  },
  {
    id: 'process',
    prompt: 'Qual processo iniciou a conexão e qual é o caminho registrado?',
    points: 1,
    criteria: ['Identifica msedge.exe e transcreve o caminho registrado sem inferir execução de outro binário.'],
  },
  {
    id: 'threat',
    prompt: 'Qual ameaça ou categoria de detecção foi registrada?',
    points: 1,
    criteria: ['Identifica a categoria de phishing e o nome fictício da detecção.'],
  },
  {
    id: 'action',
    prompt: 'Qual ação foi realizada pela ferramenta? Explique o que o evento confirma.',
    points: 1,
    criteria: ['Explica que a conexão web foi bloqueada e não confunde bloqueio com remediação completa.'],
  },
  {
    id: 'compromise-evidence',
    prompt: 'Há evidências suficientes neste evento para confirmar comprometimento do equipamento? Justifique usando campos do log e reconheça limitações.',
    points: 1.5,
    criteria: [
      'Distingue alerta/detecção de incidente confirmado.',
      'Usa os campos de ação, resultado e contexto como evidências.',
      'Reconhece que um evento isolado não confirma nem exclui comprometimento.',
    ],
  },
  {
    id: 'summary',
    prompt: 'Escreva um resumo da investigação com suas próprias palavras.',
    points: 2.5,
    criteria: [
      'Resume contexto, detecção e ação observada.',
      'Distingue fatos do log de hipóteses e explicita próximos passos ou limitações.',
    ],
  },
]

const demoActivity: Activity = {
  id: 'demo-sophos-xdr-web-block',
  version: 1,
  moduleId: 'module-logs',
  title: 'Alerta Sophos XDR: bloqueio de endereço web',
  description:
    'Analise um alerta fictício de proteção web e sustente suas conclusões apenas com os campos disponíveis.',
  context:
    'O usuário relata que o navegador exibiu uma página de bloqueio ao abrir um link recebido em uma mensagem de treinamento. O evento abaixo foi preparado exclusivamente para demonstração; os domínios usam example.net e os endereços IP são reservados para documentação.',
  published: true,
  updatedAt: '2026-12-23T12:00:00.000Z',
  logs: [
    {
      id: 'sophos-json-event',
      title: 'sophos-xdr-web-protection.json',
      format: 'json',
      rawContent: `{
  "vendor": "Sophos",
  "product": "Sophos XDR",
  "event_type": "web_control",
  "timestamp": "2026-12-23T14:12:08Z",
  "timezone": "UTC",
  "severity": "medium",
  "device": {
    "hostname": "ENG-WKS-014",
    "operating_system": "Windows 11 Enterprise",
    "user": "academy\\\\ana.silva",
    "source_ip": "192.0.2.44"
  },
  "process": {
    "name": "msedge.exe",
    "path": "C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe",
    "pid": 4820
  },
  "network": {
    "destination_ip": "198.51.100.27",
    "destination_port": 443,
    "url": "https://login-example.example.net/session",
    "protocol": "HTTPS"
  },
  "detection": {
    "name": "Phishing URL blocked",
    "category": "phishing",
    "action": "blocked",
    "result": "connection_denied"
  },
  "file_quarantined": false,
  "remediation_status": "not_applicable",
  "case_reference": "DEMO-SOC-2026-0042"
}`,
    },
    {
      id: 'sophos-text-event',
      title: 'endpoint-context.txt',
      format: 'text',
      rawContent: `2026-12-23T14:12:08Z INFO [DEMO-SOC-2026-0042] Endpoint ENG-WKS-014 reported web protection event
2026-12-23T14:12:08Z WARN [Sophos XDR] Detection="Phishing URL blocked" User="academy\\ana.silva"
2026-12-23T14:12:08Z INFO [Network] Destination=198.51.100.27:443 Action=blocked Result=connection_denied
2026-12-23T14:12:08Z INFO [Remediation] FileQuarantined=false Status=not_applicable`,
    },
  ],
  questions: demoQuestions,
}

export function createDemoSeed(): AcademyState {
  return {
    schemaVersion: 1,
    modules: [
      {
        id: 'module-logs',
        title: 'Fundamentos de logs',
        description: 'Leitura, campos e interpretação baseada em evidências.',
        position: 1,
        published: true,
      },
      {
        id: 'module-networks',
        title: 'Fundamentos de redes',
        description: 'Endereços, portas e protocolos.',
        position: 2,
        published: true,
      },
    ],
    activities: [demoActivity],
    submissions: [],
    evaluations: [],
    trailItems: [],
    trailAssignments: [],
    profiles: [],
    events: [],
  }
}
