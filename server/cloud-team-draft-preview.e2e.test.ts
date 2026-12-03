import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { expect, it } from "vitest";
import { launchCloudSendFixture } from "../scripts/testing/cloud-send-fixture.ts";
import { hostTimeout } from "./testing/host-timeout.ts";

it("only the uploader can preview a staged Markdown file by its generated name", async () => {
  const fx = await launchCloudSendFixture({ onePasswordToken: `ops_fake-${randomUUID()}`, team: { id: "drafts", name: "Drafts", noAi: true } });
  try {
    const team = fx.team!;
    const users = await Promise.all((["owner", "admin", "member"] as const).map(async role => {
      const session = await team.pair({ email: `${role}@example.test`, role });
      expect(session.status).toBe(200);
      return session.token!;
    }));
    const upload = async (token: string, name: string, mime: string, text: string) => {
      const answer = await team.as(token, "POST", `/api/files?name=${name}`, new TextEncoder().encode(text), { "content-type": mime });
      expect(answer.status).toBe(201);
      return answer.body.path as string;
    };
    const preview = (token: string, name: string) => fetch(`${team.base}/api/files/draft-preview?name=${encodeURIComponent(name)}`, {
      headers: { ...fx.edge, authorization: `Bearer ${token}` },
    });
    for (const uploader of [users[0]!, users[2]!]) {
      const content = "# Private draft";
      const path = await upload(uploader, "notes.md", "text/markdown", content);
      const name = basename(path);
      const mine = await preview(uploader, name);
      expect([mine.status, await mine.text()]).toEqual([200, content]);
      expect(mine.headers.get("cache-control")).toContain("no-store");
      for (const other of users.filter(person => person !== uploader)) expect((await preview(other, name)).status).toBe(404);
      const textOnly = await upload(uploader, "notes.txt", "text/plain", content);
      for (const refused of [path, `../${name}`, basename(textOnly)]) expect((await preview(uploader, refused)).status).toBe(404);
    }
  } finally { await fx.close(); }
}, hostTimeout(120_000));
