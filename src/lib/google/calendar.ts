import { google } from "googleapis";
import { getAuthorizedGoogleClient } from "./oauth";

export async function listCalendarEvents(params: {
  userId: string;
  timeMinIso: string;
  timeMaxIso: string;
}) {
  const { client } = await getAuthorizedGoogleClient(params.userId);
  const calendar = google.calendar({ version: "v3", auth: client });
  const res = await calendar.events.list({
    calendarId: "primary",
    timeMin: params.timeMinIso,
    timeMax: params.timeMaxIso,
    singleEvents: true,
    orderBy: "startTime",
    maxResults: 20,
  });

  return (res.data.items || []).map((e) => ({
    id: e.id,
    summary: e.summary || "(No title)",
    start: e.start?.dateTime || e.start?.date,
    end: e.end?.dateTime || e.end?.date,
    description: e.description || undefined,
    htmlLink: e.htmlLink || undefined,
  }));
}

export async function createCalendarEvent(params: {
  userId: string;
  title: string;
  startIso: string;
  endIso: string;
  description?: string;
  timezone?: string;
}) {
  const { client } = await getAuthorizedGoogleClient(params.userId);
  const calendar = google.calendar({ version: "v3", auth: client });
  const res = await calendar.events.insert({
    calendarId: "primary",
    requestBody: {
      summary: params.title,
      description: params.description,
      start: {
        dateTime: params.startIso,
        timeZone: params.timezone || "Asia/Manila",
      },
      end: {
        dateTime: params.endIso,
        timeZone: params.timezone || "Asia/Manila",
      },
    },
  });

  return {
    id: res.data.id,
    summary: res.data.summary,
    start: res.data.start?.dateTime,
    end: res.data.end?.dateTime,
    htmlLink: res.data.htmlLink,
  };
}

export async function deleteCalendarEvent(params: {
  userId: string;
  eventId: string;
}) {
  const { client } = await getAuthorizedGoogleClient(params.userId);
  const calendar = google.calendar({ version: "v3", auth: client });
  await calendar.events.delete({
    calendarId: "primary",
    eventId: params.eventId,
  });
  return { deleted: true, eventId: params.eventId };
}
