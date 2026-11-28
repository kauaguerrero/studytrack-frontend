/**
 * Mensagem que a página `/aulas-vivo/encerrada` envia pro `window.parent`
 * quando o cliente BBB (dentro do iframe) navega pra lá via `logoutURL`
 * (ver `bbb_service.create_meeting`). Sem isso, sair da aula pelo controle
 * nativo do BBB deixava o iframe preso na própria tela de logout do BBB,
 * dentro do app da StudyTrack.
 */
export const BBB_MEETING_ENDED_MESSAGE = 'studytrack:bbb-meeting-ended';
