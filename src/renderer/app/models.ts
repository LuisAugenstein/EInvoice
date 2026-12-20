export interface PositionForm {
  id: number;
  name: string;
  quantity: string;
  netUnitPrice: string;
}

export interface SuccessState {
  pdfPath: string;
  customerEmail: string;
  mailSubject: string;
  mailBody: string;
}

export interface Notice {
  kind: 'success' | 'error';
  message: string;
}
