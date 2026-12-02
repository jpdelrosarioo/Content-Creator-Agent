export interface InlineAction {
  label: string;
  callbackData: string;
}

export interface IncomingUserMessage {
  channel: "telegram" | "whatsapp";
  chatId: string;
  username?: string;
  text?: string;
  audioBuffer?: Buffer;
  audioMimeType?: string;
}

export interface MessagingAdapter {
  sendText(
    chatId: string,
    text: string,
    actions?: InlineAction[][]
  ): Promise<number | undefined>;
}
