import { PDFCheckBox, PDFTextField, type PDFDocument } from "pdf-lib";

export type FormField =
  | { name: string; kind: "text"; value: string; maxLength?: number; multiline: boolean }
  | { name: string; kind: "checkbox"; value: boolean };

export type FormValues = ReadonlyMap<string, string | boolean>;

export function readFields(document: PDFDocument): FormField[] {
  return document.getForm().getFields().flatMap<FormField>((field) => {
    const name = field.getName();
    if (field.isReadOnly()) return [];
    if (field instanceof PDFTextField && !field.isPassword() && !field.isFileSelector()) {
      return [{
        name, kind: "text", value: field.getText() ?? "",
        maxLength: field.getMaxLength(), multiline: field.isMultiline(),
      }];
    }
    if (field instanceof PDFCheckBox) return [{ name, kind: "checkbox", value: field.isChecked() }];
    return [];
  });
}

export function writeFields(document: PDFDocument, values: FormValues) {
  if (!values.size) return;
  const form = document.getForm();
  for (const [name, value] of values) {
    const field = form.getField(name);
    try {
      if (field instanceof PDFTextField && typeof value === "string") {
        field.setText(value || undefined);
        field.defaultUpdateAppearances(form.getDefaultFont());
      }
      if (field instanceof PDFCheckBox && typeof value === "boolean") {
        if (value) field.check();
        else field.uncheck();
        field.defaultUpdateAppearances();
      }
    } catch (error) {
      throw new Error(`Could not fill “${name}”. ${error instanceof Error ? error.message : ""}`);
    }
  }
}
