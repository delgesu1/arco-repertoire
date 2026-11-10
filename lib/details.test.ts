import { describe, expect, it } from "vitest";
import { programText, programTitle, roman } from "./details";
import type { PieceBase } from "./types";

const base = { composerName: "Felix Mendelssohn", dates: "1809–1847" } as PieceBase;
const concerto = { ...base, title: "Concerto in E minor, Op. 64", type: "concerto", settings: ["orchestra"] };

describe("program text", () => {
  it("numbers movements in Roman numerals", () => {
    expect(roman(1)).toBe("I");
    expect(roman(4)).toBe("IV");
    expect(roman(9)).toBe("IX");
    expect(roman(14)).toBe("XIV");
  });

  it("names the violin where the catalogue leaves it implicit", () => {
    expect(programTitle(concerto, "Violin")).toBe("Violin Concerto in E minor, Op. 64");
    expect(programTitle({ ...base, title: "Sonata No. 1 in G major, Op. 78", type: "sonata", settings: ["piano"] }, "Violin")).toBe(
      "Violin Sonata No. 1 in G major, Op. 78",
    );
    expect(programTitle({ ...base, title: "Concerto for Two Violins in D minor, BWV 1043", type: "duet", settings: ["orchestra"] }, "Violin")).toBe(
      "Concerto for Two Violins in D minor, BWV 1043",
    );
    // chamber titles already name their ensemble
    expect(programTitle({ ...base, title: "Piano Quintet in A major, D. 667" }, "Violin")).toBe("Piano Quintet in A major, D. 667");
  });

  it("writes composer, title and movements", () => {
    expect(programText(concerto, { movements: ["Allegro molto appassionato", "Andante", "Allegro molto vivace"], kind: "movements" }, "Violin")).toBe(
      "Felix Mendelssohn (1809–1847)\nViolin Concerto in E minor, Op. 64\nI. Allegro molto appassionato\nII. Andante\nIII. Allegro molto vivace",
    );
    expect(programText(concerto, null, "Violin")).toBe("Felix Mendelssohn (1809–1847)\nViolin Concerto in E minor, Op. 64");
  });

  it("numbers a set's pieces 1, 2, 3", () => {
    expect(programText({ ...base, title: "6 Pieces" }, { movements: ["Polonaise", "Guitarre"], kind: "pieces" }, "Violin")).toBe(
      "Felix Mendelssohn (1809–1847)\n6 Pieces\n1. Polonaise\n2. Guitarre",
    );
  });

  it("credits the arranger after the title, with or without movement details", () => {
    const arranged = {
      ...base,
      composerName: "Giovanni Bottesini",
      dates: "1821–1889",
      title: "Passione amorosa (for four double basses)",
      arranger: "Klaus Trumpf",
    };
    const expected = "Giovanni Bottesini (1821–1889)\nPassione amorosa (for four double basses)\narr. Klaus Trumpf";
    expect(programText(arranged, null, "Violin")).toBe(expected);
    expect(programText(arranged, { movements: ["Allegro", "Andante"], kind: "movements" }, "Violin")).toBe(
      `${expected}\nI. Allegro\nII. Andante`,
    );
  });

  it("keeps the arranger on a violin version's program text", () => {
    expect(programText({ ...concerto, arranger: "Fritz Kreisler" }, { movements: ["Allegro"] }, "Violin")).toBe(
      "Felix Mendelssohn (1809–1847)\nViolin Concerto in E minor, Op. 64\narr. Fritz Kreisler\nI. Allegro",
    );
  });
});
