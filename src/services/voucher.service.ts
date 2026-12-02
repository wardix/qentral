import fs from "fs";
import path from "path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { env } from "../config/env";
import { WIB_TIMEZONE } from "../shared/date";

export interface RenderVoucherOptions {
  templatePath?: string;
  name: string;
  endPeriodDate: Date;
}

export async function renderBirthdayVoucher(
  options: RenderVoucherOptions
): Promise<Buffer> {
  let templatePath = options.templatePath || env.BIRTHDAY_GIFT_VOUCHER_TEMPLATE_PATH;
  if (!fs.existsSync(templatePath)) {
    const localAssetPath = path.resolve(process.cwd(), "assets/birthday-voucher-template.png");
    if (fs.existsSync(localAssetPath)) {
      templatePath = localAssetPath;
    }
  }
  const { name, endPeriodDate } = options;

  const textNameAreaX = 4;
  const textNameAreaY = 460;
  const textNameAreaWidth = 736;
  const textNameAreaHeight = 100;
  const textNameFontSize = 68;

  const textEndPeriodX = 68;
  const textEndPeriodY = 1020;
  const textEndPeriodWidth = 398;
  const textEndPeriodFontSize = 32;

  const formattedEndPeriodDate = endPeriodDate.toLocaleString("id-ID", {
    timeZone: WIB_TIMEZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const image = await loadImage(templatePath);
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext("2d");

  context.drawImage(image, 0, 0);

  let fontSize = textNameFontSize;
  context.font = `bold ${fontSize}px sans-serif`;
  context.fillStyle = "#FFD533";

  let textMetrics = context.measureText(name);
  let textWidth = textMetrics.width;

  while (textWidth > textNameAreaWidth && fontSize > 10) {
    fontSize -= 2;
    context.font = `bold ${fontSize}px sans-serif`;
    textMetrics = context.measureText(name);
    textWidth = textMetrics.width;
  }

  context.fillText(
    name,
    textNameAreaX + (textNameAreaWidth - textWidth) / 2,
    textNameAreaY + (textNameAreaHeight + fontSize) / 2
  );

  context.font = `bold ${textEndPeriodFontSize}px sans-serif`;
  context.fillStyle = "#FFFFFF";
  textWidth = context.measureText(formattedEndPeriodDate).width;
  context.fillText(
    formattedEndPeriodDate,
    textEndPeriodX + (textEndPeriodWidth - textWidth) / 2,
    textEndPeriodY
  );

  return canvas.toBuffer("image/png");
}
