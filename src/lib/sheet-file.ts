// Formatos aceitos nas importações por planilha (o servidor lê todos em app/utils/workbook.py).

const EXCEL = '.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';

/** Só Excel: modelos com várias abas (grade de horários, Plurall). */
export const EXCEL_ACCEPT = EXCEL;
/** Excel ou CSV: listas simples (alunos, flashcards, gabarito). */
export const SHEET_ACCEPT = `${EXCEL},.csv,text/csv`;

export const isExcelFile = (name: string) => /\.xlsx?$/i.test(name);
export const isSheetFile = (name: string) => /\.(xlsx?|csv)$/i.test(name);
