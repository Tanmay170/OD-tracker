// Reads the sample department lists in sample-data/lists in every supported format.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readStudentList } from "@/lib/studentList";

const dir = path.join(__dirname, "..", "sample-data", "lists");
const load = (name: string) => new File([fs.readFileSync(path.join(dir, name))], name);
const ALL = ["RA2311004010001", "RA2311004010005", "RA2311004010006", "RA2311004010009", "RA2311004010010", "RA2311004010099"];

describe("reading a department's student list", () => {
  for (const name of ["expo-volunteers.csv", "expo-volunteers.xlsx", "expo-volunteers.pdf", "expo-volunteers.docx"]) {
    it(`finds every Reg. No. in ${path.extname(name)}`, async () => {
      expect(await readStudentList(load(name))).toEqual({ regNos: ALL });
    });
  }

  it("refuses other file types", async () => {
    expect(await readStudentList(new File(["x"], "photo.png"))).toHaveProperty("error");
  });

  it("says so when a file has no Reg. Nos.", async () => {
    expect(await readStudentList(new File(["name,section\nAditi,A"], "list.csv"))).toEqual({
      error: "No Reg. Nos. (like RA2311004010123) were found in that file.",
    });
  });

  it("explains a damaged file instead of crashing", async () => {
    const result = await readStudentList(new File(["not really a spreadsheet"], "broken.xlsx"));
    expect(result).toHaveProperty("error");
    expect((result as { error: string }).error).toMatch(/Couldn't read/);
  });
});
