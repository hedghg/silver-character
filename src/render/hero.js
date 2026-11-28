import { TH, shade, rr, circ, ink } from '@as/render/theme.js';
import { clamp, TAU } from '@as/core/math.js';
import { drawLabel, labelWidth, labelStyle } from '@as/render/label.js';
import { hpRatio, reloadTime } from '@as/entities/brawler.js';
import { drawMiraBody } from '@as/render/mira.js';
import { drawAliceBody } from '@as/render/alice.js';
import { detailTorso, detailFace, detailWeapon, detailBackpack, detailFeatures, detailHat } from '@as/render/hero-detail.js';
import { drawPin } from '@as/ui/cosmetics.js';
import {
  drawRobe, drawPilgrimPack, drawHaloGlow, drawBlush, drawCrystalStaff,
  drawSunRobe, drawSunCape, drawSunRays, drawSunHood, drawLantern,
  drawPajamas, drawPlugCord, drawBulbGlow, drawBulbFace, drawLampshade, drawLamp,
} from '@as/render/auris.js';
import {
  drawTail, drawVest, drawEars, drawCatFace, drawBeskozyrka, drawTray, drawPawPad, pawColor,
  drawCollar, drawRaincoat, drawDixie, drawSouwester, drawBasket,
} from '@as/render/cat.js';
import {
  drawPeacoat, drawCaptainFace, drawCaptainCap, drawRopeCoil, drawAnchor,
  drawHarborCoat, drawHarborCap, drawHarborFace, drawLifebuoy,
} from '@as/render/captain.js';
import { drawFireCoat, drawFireHelmet, drawAirTank } from '@as/render/fireman.js';
import { drawDiveSuit, drawDiverGoggles, drawAirPump } from '@as/render/diver.js';
import { drawBandCoat, drawShako, drawBassDrum } from '@as/render/bandmaster.js';
import { drawParadeCoat, drawBearskin, drawRoyalCape } from '@as/render/royal.js';
import { drawWitchHat, drawWeepyEyes, drawScaleBeam, drawBroomSlung, drawBroomMount, BOOT } from '@as/render/nile.js';
import { drawDuffel, drawPatchwork, drawBuglerFace, drawHairBack, drawHairFront, drawDotBandana, drawHorn, drawMarch, drawBucket, BOOTS } from '@as/render/trubik.js';
import { drawBombCrate, drawHazardBody, blockHead, drawScreenFace, drawHardhat, drawDrumLauncher, BEACON_W } from '@as/render/demolisher.js';
import { eggHead, drawCoilFrog, drawNetCape, drawBraids, drawFerryFace, drawSwampHat, drawLanternPole } from '@as/render/ferry.js';
import { drawFrostCape, drawFrostRobe, drawFrostHoodBack, drawHermitFace, drawFrostHoodTop, drawFrostStaff } from '@as/render/hermit.js';
import { drawTailcoat, drawTeslaTop, drawTeslaPack, drawCoilRod } from '@as/render/tesla.js';
import { drawReaperRobe, drawReaperHood, drawTatterCape, drawSickle } from '@as/render/reaper.js';
import { drawWeldApron, drawWeldMask, drawGasTanks, drawTorchGun } from '@as/render/welder.js';
import { drawAuroraRobe, drawAuroraCrown, drawAuroraCape, drawAuroraStaff } from '@as/render/aurora.js';
import { drawRocketVest, drawPartyCone, drawRocketRack, drawFireworkLauncher } from '@as/render/pyro.js';
import { drawNightRobe, drawMoonHat, drawMoonScale, drawMoonCloak } from '@as/render/moon.js';
import { drawLilyDress, drawLilyHat, drawLotusPole } from '@as/render/lilies.js';
import { drawHairCap } from '@as/render/hair.js';
import { drawJerkin, drawRangerHat, drawLeafCloak, drawLongbow } from '@as/render/ranger.js';
import { drawGuardTabard, drawSallet, drawWatchCloak, drawCrossbow, drawMark } from '@as/render/sentinel.js';

/**
 * Конструкция персонажа: «голова + тело» (чиби) со слоями кастомизации.
 * Важно: голова не крутится вслед за прицелом — она лишь чуть наклоняется
 * в его сторону и зеркалится влево/вправо. За прицелом следуют только руки с оружием.
 */

const R = 16; // локальный радиус: вся геометрия описана в этих единицах

/* Цвет бойца для рисовалки. Скин может перекрасить его (`tint` — рыжина
   Коржика в другом облике), а `b.color` не трогает: им красятся эффекты,
   осколки и команда, и перекрашивать их облику незачем. */
const colorOf = (b) => b.skin.tint ?? b.color;

/* ---------------- слой: шляпа ---------------- */
function drawHat(ctx, type, r, col, lw) {
  const dark = shade(col, 0.62), light = shade(col, 1.25);
  const top = -r;
  switch (type) {
    case 'helmet':
      ctx.fillStyle = '#94a7b8';
      ctx.beginPath(); ctx.arc(0, top + 5, r * 0.92, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = '#53677e'; rr(ctx, -r * 0.98, top + 2, r * 1.96, 6, 3); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = light; rr(ctx, -3, top - 6, 6, 10, 3); ctx.fill(); ink(ctx, lw * 0.8);
      break;
    case 'cap':
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(0, top + 5, r * 0.9, Math.PI, 0); ctx.closePath(); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = shade(col, 0.5);
      ctx.beginPath(); ctx.ellipse(r * 0.5, top + 6, r * 0.8, 5, 0, 0, Math.PI * 2); ctx.fill(); ink(ctx, lw);
      break;
    case 'hood':
      /* Наклонные грани наверху повторяют угловатый силуэт портрета, а
         открытый низ сохраняет отдельный силуэт маски. */
      ctx.fillStyle = shade(col, 0.45);
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.27);
      ctx.lineTo(r * 0.48, -r * 1.16);
      ctx.quadraticCurveTo(r * 0.94, -r * 0.91, r * 1.07, -r * 0.05);
      ctx.bezierCurveTo(r * 1.10, r * 0.25, r * 1.02, r * 0.51, r * 0.84, r * 0.67);
      ctx.quadraticCurveTo(r * 0.72, r * 0.76, r * 0.62, r * 0.61);
      ctx.lineTo(r * 0.69, r * 0.30);
      ctx.bezierCurveTo(r * 0.76, -r * 0.20, r * 0.51, -r * 0.58, 0, -r * 0.68);
      ctx.bezierCurveTo(-r * 0.51, -r * 0.58, -r * 0.76, -r * 0.20, -r * 0.69, r * 0.30);
      ctx.lineTo(-r * 0.62, r * 0.61);
      ctx.quadraticCurveTo(-r * 0.72, r * 0.76, -r * 0.84, r * 0.67);
      ctx.bezierCurveTo(-r * 1.02, r * 0.51, -r * 1.10, r * 0.25, -r * 1.07, -r * 0.05);
      ctx.quadraticCurveTo(-r * 0.94, -r * 0.91, -r * 0.48, -r * 1.16);
      ctx.lineTo(0, -r * 1.27);
      ctx.closePath();
      ctx.fill(); ink(ctx, lw);
      break;
    case 'halo':
      ctx.strokeStyle = '#ffe57a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, top - 11, r * 0.72, r * 0.26, 0, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'crown':
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, top + 4); ctx.lineTo(-r * 0.8, top - 12); ctx.lineTo(-r * 0.3, top - 3);
      ctx.lineTo(0, top - 16); ctx.lineTo(r * 0.3, top - 3); ctx.lineTo(r * 0.8, top - 12); ctx.lineTo(r * 0.8, top + 4);
      ctx.closePath(); ctx.fill(); ink(ctx, lw);
      break;
    case 'horns':
      ctx.fillStyle = '#f2e3c9';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * r * 0.55, top + 6);
        ctx.quadraticCurveTo(s * r * 1.15, top - 4, s * r * 0.95, top - 16);
        ctx.quadraticCurveTo(s * r * 0.62, top - 6, s * r * 0.3, top + 4);
        ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.85);
      }
      break;
    case 'bandana': {
      /* Бандана закрывает всю макушку до бровей: тонкая лента на лбу терялась
         на игровом масштабе, и голова читалась лысой. Синяя ткань нарочно
         не в цвет бойца — оранжевая на оранжевой голове слилась бы. Гогглы
         подняты на лоб, чтобы лицо не повторяло Вольта. */
      const cloth = '#3a78b5', fold = '#2a5a8a';
      ctx.fillStyle = fold;
      for (const [y, len] of [[-r * 0.36, 1.34], [-r * 0.5, 1.2]]) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.8, y);
        ctx.quadraticCurveTo(-r * 1.15, y + r * 0.04, -r * len, y + r * 0.5);
        ctx.lineTo(-r * (len - 0.28), y + r * 0.38);
        ctx.quadraticCurveTo(-r * 0.95, y + r * 0.16, -r * 0.78, y + r * 0.16);
        ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.75);
      }
      ctx.fillStyle = cloth;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, Math.PI + 0.36, -0.36);
      ctx.quadraticCurveTo(0, -r * 0.12, -r * 0.98, -r * 0.37);
      ctx.closePath(); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = fold; circ(ctx, -r * 0.86, -r * 0.4, r * 0.2); ctx.fill(); ink(ctx, lw * 0.7);
      ctx.fillStyle = '#a9d2f5';
      for (const [x, y] of [[-r * 0.52, -r * 0.4], [r * 0.16, -r * 0.42], [r * 0.7, -r * 0.46]]) {
        circ(ctx, x, y, r * 0.08); ctx.fill();
      }
      // гогглы на лбу
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(-r * 0.86, -r * 0.62); ctx.lineTo(r * 0.94, -r * 0.7); ctx.stroke();
      for (const x of [-r * 0.1, r * 0.42]) {
        ctx.fillStyle = '#cfe9ff'; circ(ctx, x, -r * 0.7, r * 0.18); ctx.fill(); ink(ctx, lw * 0.7);
        ctx.fillStyle = 'rgba(255,255,255,.85)'; circ(ctx, x - r * 0.06, -r * 0.76, r * 0.06); ctx.fill();
      }
      // антенна: та же высота, что была у старой, — под неё подогнан кадр лобби
      ctx.strokeStyle = TH.outline; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(r * 0.2, top + 1); ctx.lineTo(r * 0.2, top - 14); ctx.stroke();
      ctx.fillStyle = '#ff5a5a'; circ(ctx, r * 0.2, top - 17, 5); ctx.fill(); ink(ctx, lw * 0.8);
      break;
    }
  }
}

/* ---------------- слой: глаза (зрачки косятся на прицел) ---------------- */
function drawEyes(ctx, type, r, pdx, pdy, lw) {
  const ey = -r * 0.05;
  const ex = r * 0.34;
  switch (type) {
    case 'mask':
      ctx.fillStyle = '#1b2230'; rr(ctx, -r * 0.95, ey - 7, r * 1.9, 14, 5); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = '#ffffff';
      for (const s of [-1, 1]) { rr(ctx, s * ex - 5 + pdx, ey - 3, 10, 5, 2.5); ctx.fill(); }
      break;
    case 'goggles':
      ctx.strokeStyle = '#6b4a2f'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-r * 0.95, ey); ctx.lineTo(r * 0.95, ey); ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#cfe9ff'; circ(ctx, s * ex, ey, r * 0.3); ctx.fill(); ink(ctx, lw);
        ctx.fillStyle = 'rgba(255,255,255,.8)'; circ(ctx, s * ex - 2 + pdx * 0.5, ey - 2, r * 0.1); ctx.fill();
      }
      break;
    case 'angry':
      for (const s of [-1, 1]) {
        ctx.fillStyle = TH.eyeWhite; circ(ctx, s * ex, ey, r * 0.26); ctx.fill(); ink(ctx, lw * 0.8);
        ctx.fillStyle = TH.pupil; circ(ctx, s * ex + pdx, ey + pdy, r * 0.12); ctx.fill();
      }
      ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.2; ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * r * 0.58, ey - r * 0.34); ctx.lineTo(s * r * 0.12, ey - r * 0.12);
        ctx.stroke();
      }
      break;
    case 'happy':
      ctx.strokeStyle = TH.outline; ctx.lineWidth = lw * 1.1; ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.arc(s * ex, ey + 2, r * 0.22, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      }
      break;
    default:
      for (const s of [-1, 1]) {
        ctx.fillStyle = TH.eyeWhite; circ(ctx, s * ex, ey, r * 0.27); ctx.fill(); ink(ctx, lw * 0.8);
        ctx.fillStyle = TH.pupil; circ(ctx, s * ex + pdx, ey + pdy, r * 0.13); ctx.fill();
      }
  }
}

/* ---------------- слой: аксессуар за спиной ---------------- */
function drawAcc(ctx, type, r, col, lw, t) {
  switch (type) {
    case 'capacitor':
      /* Компактный источник питания лишь выглядывает из-за плеча: он связывает
         Вольта с разрядником, не превращая лёгкого стрелка в тяжёлого техника. */
      ctx.fillStyle = '#293d52';
      rr(ctx, -r * 0.82, -r * 0.56, r * 0.58, r * 1.08, 4); ctx.fill(); ink(ctx, lw * 0.78);
      ctx.fillStyle = '#76ecff';
      rr(ctx, -r * 0.68, -r * 0.30, r * 0.25, r * 0.48, 2); ctx.fill(); ink(ctx, lw * 0.42);
      ctx.fillStyle = '#fff36b';
      rr(ctx, -r * 0.65, -r * 0.69, r * 0.20, r * 0.18, 2); ctx.fill(); ink(ctx, lw * 0.45);
      break;
    case 'backpack':
      ctx.fillStyle = shade(col, 0.55); rr(ctx, -r * 0.6, -r * 0.5, r * 1.2, r * 1.0, 6); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = '#ffe57a'; rr(ctx, -r * 0.28, -r * 0.22, r * 0.56, r * 0.3, 3); ctx.fill(); ink(ctx, lw * 0.7);
      break;
    case 'cape': {
      const w = Math.sin(t * 3) * 3;
      ctx.fillStyle = shade(col, 0.5);
      ctx.beginPath();
      ctx.moveTo(-r * 0.75, -r * 0.35); ctx.lineTo(r * 0.75, -r * 0.35);
      ctx.quadraticCurveTo(r * 0.5 + w, r * 0.9, 0, r * 1.15);
      ctx.quadraticCurveTo(-r * 0.5 + w, r * 0.9, -r * 0.75, -r * 0.35);
      ctx.closePath(); ctx.fill(); ink(ctx, lw);
      break;
    }
    case 'pads':
      ctx.fillStyle = '#94a7b8';
      for (const s of [-1, 1]) { circ(ctx, s * r * 0.92, r * 0.1, r * 0.38); ctx.fill(); ink(ctx, lw); }
      ctx.strokeStyle = '#dce9ef'; ctx.lineWidth = lw * 0.5;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * r * 0.92 - r * 0.15, -r * 0.02);
        ctx.lineTo(s * r * 0.92 + r * 0.15, -r * 0.02); ctx.stroke();
      }
      break;
  }
}

/* ---------------- слой: эмблема класса ---------------- */
function drawEmblem(ctx, cls, s) {
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = s * 0.38; ctx.lineCap = 'round';
  ctx.beginPath();
  if (cls === 'Танк') {
    ctx.moveTo(0, -s); ctx.lineTo(s * 0.85, -s * 0.5); ctx.lineTo(s * 0.85, s * 0.3);
    ctx.lineTo(0, s); ctx.lineTo(-s * 0.85, s * 0.3); ctx.lineTo(-s * 0.85, -s * 0.5);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'Убийца') {
    ctx.moveTo(0, -s); ctx.lineTo(s * 0.55, s * 0.9); ctx.lineTo(0, s * 0.45); ctx.lineTo(-s * 0.55, s * 0.9);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'Поддержка') {
    ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.stroke();
  } else if (cls === 'Урон') {
    // молния
    ctx.moveTo(s * 0.35, -s); ctx.lineTo(-s * 0.55, s * 0.15); ctx.lineTo(0, s * 0.15);
    ctx.lineTo(-s * 0.3, s); ctx.lineTo(s * 0.6, -s * 0.2); ctx.lineTo(s * 0.05, -s * 0.2);
    ctx.closePath(); ctx.fill();
  } else if (cls === 'Контроль') {
    // снежинка
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      ctx.moveTo(-Math.cos(a) * s, -Math.sin(a) * s);
      ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
    }
    ctx.stroke();
  } else if (cls === 'Артиллерия') {
    ctx.arc(0, s * 0.2, s * 0.72, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.35); ctx.lineTo(s * 0.8, -s); ctx.stroke();
  } else {
    ctx.arc(0, 0, s * 0.85, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2); ctx.fill();
  }
}

/* ---------------- слой: оружие ---------------- */
function drawWeapon(ctx, type, r, col, lw, gilt = false) {
  switch (type) {
    case 'arcEmitter': {
      /* Раздвоенный наконечник и открытое светящееся ядро отличают разрядник
         от огнестрельного оружия даже в маленькой модели лобби. */
      ctx.fillStyle = '#64452f';
      ctx.beginPath();
      ctx.moveTo(r * 0.12, -2.8); ctx.lineTo(r * 0.48, -4.5);
      ctx.lineTo(r * 0.58, 3.8); ctx.lineTo(r * 0.28, 8.5);
      ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.8);

      ctx.fillStyle = '#33475d';
      rr(ctx, r * 0.38, -7.2, r * 0.78, 14.4, 5); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = '#76ecff';
      circ(ctx, r * 0.74, 0, 4.4); ctx.fill(); ink(ctx, lw * 0.58);
      ctx.fillStyle = '#f8ffff';
      circ(ctx, r * 0.72, -1.2, 1.8); ctx.fill();

      ctx.strokeStyle = shade(col, 1.08); ctx.lineWidth = lw * 0.95;
      for (const x of [0.91, 1.05]) {
        ctx.beginPath(); ctx.moveTo(r * x, -6.2); ctx.lineTo(r * x, 6.2); ctx.stroke();
      }

      ctx.fillStyle = TH.metalDark;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(r * 1.08, s * 2.6);
        ctx.lineTo(r * 1.62, s * 7.1);
        ctx.lineTo(r * 1.73, s * 4.3);
        ctx.lineTo(r * 1.23, s * 0.8);
        ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.72);
      }

      ctx.strokeStyle = '#fff36b'; ctx.lineWidth = lw * 0.65;
      ctx.beginPath();
      ctx.moveTo(r * 1.66, -4.2); ctx.lineTo(r * 1.54, -1.5);
      ctx.lineTo(r * 1.73, 0.2); ctx.lineTo(r * 1.54, 2.0);
      ctx.lineTo(r * 1.66, 4.2); ctx.stroke();
      break;
    }
    case 'breacher': {
      /* Два раздельных ствола и широкий дульный срез должны читаться даже
         в лобби; деревянная рукоять не даёт проломнику стать серой трубой. */
      ctx.fillStyle = '#79492f';
      ctx.beginPath();
      ctx.moveTo(r * 0.02, -3.5); ctx.lineTo(r * 0.52, -5.2);
      ctx.lineTo(r * 0.62, 4.2); ctx.lineTo(r * 0.18, 8.2);
      ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.85);

      ctx.fillStyle = shade(col, 0.72);
      rr(ctx, r * 0.42, -7, r * 0.48, 14, 3.5); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = shade(col, 1.12);
      rr(ctx, r * 0.50, -4.6, r * 0.20, 2.8, 1.4); ctx.fill();

      /* Позолота скина «Парадный привратник»: те же стволы, другой металл. */
      ctx.fillStyle = gilt ? '#e8bd4a' : TH.metal;
      rr(ctx, r * 0.76, -6.2, r * 1.02, 12.4, 2.8); ctx.fill(); ink(ctx, lw * 0.82);
      ctx.strokeStyle = gilt ? '#94701a' : TH.metalDark; ctx.lineWidth = lw * 0.62;
      ctx.beginPath(); ctx.moveTo(r * 0.83, 0); ctx.lineTo(r * 1.62, 0); ctx.stroke();

      ctx.fillStyle = gilt ? '#b88a26' : TH.metalDark;
      rr(ctx, r * 1.61, -7.2, r * 0.24, 14.4, 2.8); ctx.fill(); ink(ctx, lw * 0.68);
      ctx.fillStyle = '#1b2230';
      for (const y of [-3.2, 3.2]) { circ(ctx, r * 1.74, y, 1.9); ctx.fill(); }

      ctx.strokeStyle = '#dce9ef'; ctx.lineWidth = lw * 0.42;
      ctx.beginPath(); ctx.moveTo(r * 0.88, -3.8); ctx.lineTo(r * 1.52, -3.8); ctx.stroke();
      break;
    }
    case 'coilShotgun': {
      /* Настоящий дробовик — ложе, ствол, цевьё, — а электричество только
         поверх: медная обмотка на стволе и провод к рюкзаку. Так он остаётся
         дробовиком и не путается с разрядником Вольта. */
      ctx.strokeStyle = '#d9843a'; ctx.lineWidth = lw * 0.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(r * 0.5, -4.5); ctx.quadraticCurveTo(r * 0.1, -11, -r * 0.35, -8); ctx.stroke();

      ctx.fillStyle = '#7a4a2c';
      ctx.beginPath();
      ctx.moveTo(-r * 0.02, -3.2); ctx.lineTo(r * 0.5, -4.8);
      ctx.lineTo(r * 0.6, 4.4); ctx.lineTo(r * 0.12, 8.6);
      ctx.closePath(); ctx.fill(); ink(ctx, lw * 0.85);

      ctx.fillStyle = '#4a5563';
      rr(ctx, r * 0.42, -5.6, r * 0.5, 10.4, 3); ctx.fill(); ink(ctx, lw);

      ctx.fillStyle = TH.metal;
      rr(ctx, r * 0.86, -4.6, r * 1.02, 6.2, 2.5); ctx.fill(); ink(ctx, lw * 0.8);
      ctx.fillStyle = '#9a6238';
      rr(ctx, r * 0.98, 1.2, r * 0.5, 5.2, 2.5); ctx.fill(); ink(ctx, lw * 0.7);

      ctx.strokeStyle = '#e39447'; ctx.lineWidth = lw * 0.55;
      for (const x of [1.16, 1.3, 1.44]) {
        ctx.beginPath(); ctx.moveTo(r * x - 1, -5.2); ctx.lineTo(r * x + 1, 1.6); ctx.stroke();
      }

      ctx.fillStyle = TH.metalDark;
      rr(ctx, r * 1.82, -5.4, r * 0.18, 7.8, 2); ctx.fill(); ink(ctx, lw * 0.65);

      ctx.strokeStyle = '#fff36b'; ctx.lineWidth = lw * 0.55;
      ctx.beginPath();
      ctx.moveTo(r * 2.08, -5); ctx.lineTo(r * 2.0, -2.2); ctx.lineTo(r * 2.12, -0.6); ctx.lineTo(r * 2.02, 2);
      ctx.stroke();
      break;
    }
    case 'shotgun':
      ctx.fillStyle = TH.metal; rr(ctx, r * 0.35, -9, r * 1.15, 18, 6); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = TH.metalDark; circ(ctx, r * 0.55, 0, 6); ctx.fill(); ink(ctx, lw * 0.7);
      break;
    case 'dagger':
      ctx.fillStyle = '#dfe7f2';
      ctx.beginPath(); ctx.moveTo(r * 0.45, -6); ctx.lineTo(r * 1.35, 0); ctx.lineTo(r * 0.45, 6);
      ctx.closePath(); ctx.fill(); ink(ctx, lw);
      break;
    case 'sniper':
      ctx.fillStyle = TH.metalDark; rr(ctx, r * 0.3, -4.5, r * 1.75, 9, 4); ctx.fill(); ink(ctx, lw * 0.85);
      ctx.fillStyle = TH.metal; rr(ctx, r * 0.62, -11, r * 0.5, 8, 3); ctx.fill(); ink(ctx, lw * 0.7);
      break;
    default:
      ctx.fillStyle = TH.metal; rr(ctx, r * 0.35, -5.5, r * 0.95, 11, 5); ctx.fill(); ink(ctx, lw);
      ctx.fillStyle = TH.metalDark; rr(ctx, r * 1.0, -3.5, r * 0.32, 7, 3); ctx.fill();
  }
}

/* ---------------- спрайты боя ----------------
   Боец собран из десятков фигур с обводкой, и в бою их все строили заново
   каждый кадр: на телефоне это 0.5–0.7 мс на бойца, самая дорогая часть
   кадра. А телефон ещё и замедляет процессор в разы, когда считает нагрузку
   низкой, — и тогда кадр целиком не влезал в обновление экрана (замер боя:
   все части кадра дорожают поровну, в ~3.5 раза). Помогает только меньше
   работы на кадр.

   Боец от кадра к кадру почти не меняется: торс, рюкзак, голова с шапкой,
   оружие, ноги и руки только сдвигаются и поворачиваются. Они пекутся один
   раз в атлас бойца — одним холстом, потому что каждый новый холст браузер
   отдельно заливает в видеокарту, и на телефоне это само по себе рывок
   (см. render/label.js). Качающиеся части пекутся кадрами (см. SWAY).
   Живыми остаются тень, ауры и искры, вспышка попадания и то, что не
   печётся кадрами (LIVE_WPN и ниже).

   Голова печётся тремя слоями — затылок (уши, косы, вихры), лицо, шапка, —
   чтобы анимированная шапка или косы не отнимали копию у всей головы.
   Зрачки косятся на прицел, поэтому лицо печётся под HEAD_DIRS направлений
   взгляда; наклон головы к прицелу остаётся плавным, это сдвиг копии.
   Превью в меню рисуются как раньше, вживую: там масштаб и время свои. */

const HEAD_DIRS = 8;
/* Рамки частей в локальных единицах, с запасом на шапки, уши и обводку.
   Симметричны по x: зеркальная сторона печётся тем же прямоугольником. */
const BOX = {
  back: [-2 * R, -2 * R, 4 * R, 4 * R],
  torso: [-2 * R, -1.5 * R, 4 * R, 3.6 * R],
  head: [-1.7 * R, -2.8 * R, 3.4 * R, 4.3 * R],
  wpn: [-1.5 * R, -1.6 * R, 5.2 * R, 3.2 * R],
  leg: [-0.45 * R, -0.4 * R, 0.9 * R, 0.8 * R],
  hand: [-0.4 * R, -0.4 * R, 0.8 * R, 0.8 * R],
};
const ATLAS_W = 1024;
const PAD = 2;              // пустые пиксели между ячейками: сглаживание не цепляет соседа
/* Подвижное печётся кадрами. Всё, что качается у бойцов, — синус одной
   частоты: косы, шапки, сумка, метла, плащ, хвост. Поэтому хватает PHASES
   кадров на период, и берётся ближайший по фазе. Частоты (рад/с) обязаны
   совпадать с теми, что в самих функциях рисования, иначе кадры поедут
   не в такт. Амплитуды там в доли пикселя-двух — шестнадцать кадров на глаз
   не отличается от живого покачивания. */
const PHASES = 16;
const SWAY = {
  acc: { duffel: 3.2, broomSlung: 2.0, cape: 3, sunCape: 3, plugCord: 2.4, frostCape: 3, airPump: 2.4, royalCape: 3, watchCloak: 3, leafCloak: 3, teslaPack: 4, tatterCape: 3, auroraCape: 3, moonCloak: 2.0 },
  nape: { ferry: 2.4 },
  hat: { haloGlow: 2.6, swampHat: 1.8, dotBandana: 5, bucket: 3.4, hardhat: BEACON_W, frostHood: 2, auroraCrown: 2, partyCone: 5 },
  wpn: { scaleBeam: 2.2, moonScale: 2.2, horn: 3 },
};
const BULB_SWAY = 3;           // свечение головы-лампочки (скин Ауриса «Ночник»)
const TAIL_SWAY = [2.6, 9];     // хвост Коржика: стоя и на ходу
/* Живыми остаются: фонарь Тины (качается двумя частотами сразу — период
   длинный), слёзы Нилла (лицо и так печётся под восемь взглядов, с кадрами
   слёз копий стало бы две сотни) и горн, пока Трубик трубит. */
const LIVE_WPN = new Set(['lanternPole', 'lotusPole']);

/* Бойцы со своей фигурой целиком (render/mira.js, render/alice.js): атласа
   у них нет, они рисуются вживую — общие слои, которые атлас печёт, им
   не подходят. */
const OWN_FIGURE = new Set(['mira', 'alice']);

const phaseOf = (t, w) => Math.round(((t * w) % TAU + TAU) % TAU / TAU * PHASES) % PHASES;
const phaseT = (k, w) => k / PHASES * TAU / w;

/* Облик — строкой из полей скина. Скин у каждого бойца свой объект (копия
   скина героя), так что по самому объекту атласы плодились бы на каждый
   бой; по строке одинаковые бойцы делят один атлас. */
const skinKeys = new WeakMap();
const ATLAS_MAX = 24;          // обликов в памяти; давно не нужные вытесняются
const atlases = new Map();     // облик и резкость → атлас; порядок вставки = давность

/** Как печётся каждый слой: 0 — одной копией, число — частота покачивания,
    по кадру на фазу; false — рисуется вживую. */
function layers(b) {
  const sk = b.skin;
  return {
    back: SWAY.acc[sk.acc] ?? 0,
    nape: SWAY.nape[sk.eyes] ?? (sk.bulb ? BULB_SWAY : 0),
    face: sk.eyes === 'weepy' ? false : 0,
    hat: SWAY.hat[sk.hat] ?? 0,
    wpn: LIVE_WPN.has(sk.wpn) ? false : SWAY.wpn[sk.wpn] ?? 0,
  };
}

/* Резкость атласа — пикселей холста на локальную единицу бойца, шагом
   в четверть: мелкое дрожание масштаба не должно перепекать всё. */
function spriteRes(ctx, S) {
  const m = ctx.getTransform();
  return Math.max(1, Math.ceil(Math.hypot(m.a, m.b) * S * 4) / 4);
}

/* Последний атлас бойца: ключ облика — строка, и собирать её каждый кадр
   на каждого бойца незачем. Слабая ссылка — ушедший из боя боец не держит
   атлас. */
const lastAtlas = new WeakMap();

function heroAtlas(b, res) {
  const hit = lastAtlas.get(b);
  if (hit && hit.a.res === res) return hit.a;
  const a = atlasFor(b, res);
  lastAtlas.set(b, { a });
  return a;
}

/**
 * Испечь атласы всех бойцов матча заранее. `ctx` стоит в осях мира,
 * (x, y) — точка в кадре. Иначе атлас пёкся бы, когда боец впервые попадает
 * в кадр, — а это ровно момент, когда в кадр заходит враг, и рывок в нём
 * самый заметный. Испечённый атлас тут же ставится невидимым пикселем:
 * в видеокарту браузер заливает холст при первом рисовании, а не при печи.
 */
export function warmHeroSprites(ctx, brawlers, x, y) {
  for (const b of brawlers) {
    if (OWN_FIGURE.has(b.skin.eyes)) continue;
    const res = spriteRes(ctx, b.r / R);
    if (lastAtlas.get(b)?.a.res === res) continue;
    const a = heroAtlas(b, res);
    ctx.save();
    ctx.globalAlpha = 0.004;
    ctx.drawImage(a.canvas, 0, 0, 1, 1, x, y, 1, 1);
    ctx.restore();
  }
}

/* Атлас бойца под резкость `res`.
   Резкость своя у каждого атласа, а не общая на всех. Она зависит и от
   размера бойца, а куб силы растит его на 1.2%: на каком-то кубе выросший
   переходит на следующую ступень резкости, а остальные остаются на прежней.
   Пока резкость была общей и её смена стирала все атласы, такие бойцы
   каждый кадр стирали атласы друг друга, и всё перепекалось заново:
   на телефоне в Столкновении кадр проседал в разы после пятого куба. */
function atlasFor(b, res) {
  let sk = skinKeys.get(b.skin);
  if (sk === undefined) skinKeys.set(b.skin, sk = Object.entries(b.skin).map(([k, v]) => k + ':' + v).join(','));
  const key = `${res}|${b.hero.id}|${b.color}|${b.r}|${sk}`;
  let a = atlases.get(key);
  if (a) {
    atlases.delete(key);        // освежить: свежие в конце
  } else {
    // по одному, а не все разом: иначе сотый куб в матче перепекал бы всех, кто в кадре
    if (atlases.size >= ATLAS_MAX) atlases.delete(atlases.keys().next().value);
    a = bakeAtlas(b, res);
  }
  atlases.set(key, a);
  return a;
}

function bakeAtlas(b, res) {
  const st = layers(b);
  const S = b.r / R, lw = TH.ow / S, col = colorOf(b), tone = b.skin.tone ?? col;
  const hr = headR(b), acc = b.skin.acc;
  const jobs = [];
  const add = (name, box, w, draw) => {
    if (w === false) return;
    if (!w) { jobs.push([name, box, (c) => draw(c, 0)]); return; }
    for (let k = 0; k < PHASES; k++) jobs.push([name + '~' + k, box, (c) => draw(c, phaseT(k, w))]);
  };
  for (const face of [-1, 1]) {
    if (acc === 'tail') {
      for (const mv of [0, 1]) {
        add('tail' + face + mv, BOX.back, TAIL_SWAY[mv], (c, t) => { c.scale(face, 1); drawTail(c, R, col, lw, t, !!mv, b.skin.stripe); });
      }
    } else {
      // у Бульки два вида: на мотке и брошена; у ночного плаща — с метлой и без
      // неё (на супере метла уезжает под бойца, а плащ остаётся)
      for (const out of acc === 'coilFrog' || acc === 'moonCloak' ? [0, 1] : [0]) {
        add('back' + face + out, BOX.back, st.back, (c, t) => { c.scale(face, 1); drawBack(c, b, col, lw, t, !!out, acc === 'moonCloak' ? !out : true); });
      }
    }
    add('torso' + face, BOX.torso, 0, (c) => drawTorso(c, b, col, lw, face));
    add('nape' + face, BOX.head, st.nape, (c, t) => { c.scale(face, 1); drawNape(c, b, hr, col, lw, t); });
    add('hat' + face, BOX.head, st.hat, (c, t) => { c.scale(face, 1); drawHeadTop(c, b, hr, col, lw, t); });
    for (let i = 0; i < HEAD_DIRS; i++) {
      const a = i / HEAD_DIRS * TAU;
      const dx = Math.cos(a), dy = Math.sin(a);
      add('face' + face + i, BOX.head, st.face, (c) => {
        c.scale(face, 1);
        drawFace(c, b, hr, col, tone, lw, dx * face * 2.6, dy * 2.2, 0, 0);
      });
    }
    // флажки горна висят книзу — у горна своя копия на каждую сторону
    if (face > 0 || b.skin.wpn === 'horn') {
      add('wpn' + face, BOX.wpn, st.wpn, (c, t) => drawArm(c, b, col, lw, t, face, 0));
    }
  }
  for (const s of [0, 1]) add('leg' + s, BOX.leg, 0, (c) => { c.fillStyle = legColor(b, s); drawLeg(c, lw); });
  add('hand', BOX.hand, 0, (c) => { c.fillStyle = b.skin.hands ?? tone; circ(c, 0, 0, R * 0.25); c.fill(); ink(c, lw * 0.85); });

  // полки: ячейки слева направо, новая полка — когда строка кончилась
  const cells = {};
  let x = 0, y = 0, rowH = 0, w = 0;
  for (const [name, box] of jobs) {
    const cw = Math.ceil(box[2] * res) + PAD, ch = Math.ceil(box[3] * res) + PAD;
    if (x + cw > ATLAS_W) { x = 0; y += rowH; rowH = 0; }
    cells[name] = { px: x, py: y, cw: cw - PAD, ch: ch - PAD, box };
    x += cw; rowH = Math.max(rowH, ch); w = Math.max(w, x);
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, y + rowH);
  const c = canvas.getContext('2d');
  for (const [name, box, draw] of jobs) {
    const cell = cells[name];
    c.save();
    c.beginPath(); c.rect(cell.px, cell.py, cell.cw, cell.ch); c.clip();
    c.setTransform(res, 0, 0, res, cell.px - box[0] * res, cell.py - box[1] * res);
    c.lineJoin = 'round';
    draw(c);
    c.restore();
  }
  return { canvas, cells, st, res };
}

/* Копия слоя; `w` — его частота покачивания, тогда берётся кадр фазы `t`. */
function blit(ctx, a, name, w = 0, t = 0) {
  const cell = a.cells[w ? name + '~' + phaseOf(t, w) : name];
  const box = cell.box;
  ctx.drawImage(a.canvas, cell.px, cell.py, cell.cw, cell.ch,
    box[0], box[1], cell.cw / a.res, cell.ch / a.res);
}

/* Голова кота меньше обычной: уши, усы и поля бескозырки выходят за круг,
   и с общим радиусом Коржик смотрелся на голову крупнее соседей по меню. */
const headR = (b) => R * (b.skin.eyes === 'cat' ? 0.8 : 0.88);

/* Ноги обычно тёмный оттенок цвета бойца. У Нилла они светлые: на концепте
   низ силуэта бледный, и он же не даёт фигуре слиться в одно тёмное пятно.
   Сапоги Трубика из разных пар — лоскутный костюм и тут. Скин может
   обуть бойца цветом строкой (жёлтые сапоги Штормового, тапки Ночника) —
   это важнее всех правил бойца. s: 0 — левая. */
function legColor(b, s) {
  if (b.skin.boots?.startsWith?.('#')) return b.skin.boots;
  if (b.skin.eyes === 'bugler') return BOOTS[s];
  if (b.skin.eyes === 'cat') return pawColor(colorOf(b));
  return b.skin.boots === 'pale' ? BOOT : shade(b.color, 0.45);
}

function drawLeg(ctx, lw) {
  ctx.beginPath();
  ctx.ellipse(0, 0, R * 0.3, R * 0.22, 0, 0, Math.PI * 2);
  ctx.fill(); ink(ctx, lw * 0.8);
}

/* Аксессуар за спиной, в осях после сдвига и зеркала. */
function drawBack(ctx, b, col, lw, t, frogOut = !!b.frogOut, slung = !b.brooming) {
  const acc = b.skin.acc;
  if (acc === 'backpack') detailBackpack(ctx, R, col, lw);
  else if (acc === 'pilgrimPack') drawPilgrimPack(ctx, R, lw);
  else if (acc === 'ropeCoil') drawRopeCoil(ctx, R, lw);
  else if (acc === 'duffel') drawDuffel(ctx, R, lw, t);
  // Булька за мотком, пока её не бросили
  else if (acc === 'coilFrog') drawCoilFrog(ctx, R, lw, frogOut);
  // метла Нилла висит за спиной всегда, кроме супера: там она уезжает под бойца
  else if (acc === 'broomSlung') { if (slung) drawBroomSlung(ctx, R, lw, t); }
  else if (acc === 'bombCrate') drawBombCrate(ctx, R, lw);
  else if (acc === 'frostCape') drawFrostCape(ctx, R, lw, t);
  // скины (heroes/skins.js)
  else if (acc === 'sunCape') drawSunCape(ctx, R, lw, t);
  else if (acc === 'plugCord') drawPlugCord(ctx, R, lw, t);
  else if (acc === 'lifebuoy') drawLifebuoy(ctx, R, lw);
  else if (acc === 'airTank') drawAirTank(ctx, R, lw);
  else if (acc === 'airPump') drawAirPump(ctx, R, lw, t);
  else if (acc === 'bassDrum') drawBassDrum(ctx, R, lw);
  else if (acc === 'royalCape') drawRoyalCape(ctx, R, lw, t);
  else if (acc === 'watchCloak') drawWatchCloak(ctx, R, lw, t);
  else if (acc === 'leafCloak') drawLeafCloak(ctx, R, lw, t);
  else if (acc === 'teslaPack') drawTeslaPack(ctx, R, lw, t);
  else if (acc === 'tatterCape') drawTatterCape(ctx, R, lw, t);
  else if (acc === 'gasTanks') drawGasTanks(ctx, R, lw);
  else if (acc === 'auroraCape') drawAuroraCape(ctx, R, lw, t);
  else if (acc === 'moonCloak') { drawMoonCloak(ctx, R, lw, t); if (slung) drawBroomSlung(ctx, R, lw, t, true); }
  else if (acc === 'rocketRack') drawRocketRack(ctx, R, lw);
  else drawAcc(ctx, acc, R, col, lw, t);
}

/* торс со «формой»: тёмный низ, ремень, эмблема класса */
function drawTorso(ctx, b, col, lw, face) {
  const body = b.skin.body;
  if (body === 'vest') drawVest(ctx, R, lw, face);
  else if (body === 'robe') drawRobe(ctx, R, lw, face);
  else if (body === 'peacoat') drawPeacoat(ctx, R, lw, face);
  else if (body === 'patchwork') drawPatchwork(ctx, R, lw, face);
  else if (body === 'hazard') drawHazardBody(ctx, R, lw);
  else if (body === 'frostRobe') drawFrostRobe(ctx, R, lw);
  // скины (heroes/skins.js)
  else if (body === 'collar') drawCollar(ctx, R, lw, face);
  else if (body === 'raincoat') drawRaincoat(ctx, R, lw, face);
  else if (body === 'sunRobe') drawSunRobe(ctx, R, lw, face);
  else if (body === 'pajamas') drawPajamas(ctx, R, lw, face);
  else if (body === 'harborCoat') drawHarborCoat(ctx, R, lw, face);
  else if (body === 'overalls') drawPatchwork(ctx, R, lw, face, 'overalls');
  else if (body === 'fireCoat') drawFireCoat(ctx, R, lw, face);
  else if (body === 'diveSuit') drawDiveSuit(ctx, R, lw, face);
  else if (body === 'bandCoat') drawBandCoat(ctx, R, lw, face);
  else if (body === 'paradeCoat') drawParadeCoat(ctx, R, lw, face);
  else if (body === 'tabard') drawGuardTabard(ctx, R, lw, face);
  else if (body === 'jerkin') drawJerkin(ctx, R, lw, face);
  else if (body === 'netCape') drawNetCape(ctx, R, lw, face);
  else if (body === 'tailcoat') drawTailcoat(ctx, R, lw, face);
  else if (body === 'reaperRobe') drawReaperRobe(ctx, R, lw);
  else if (body === 'weldApron') drawWeldApron(ctx, R, lw);
  else if (body === 'auroraRobe') drawAuroraRobe(ctx, R, lw);
  else if (body === 'rocketVest') drawRocketVest(ctx, R, lw);
  else if (body === 'nightRobe') drawNightRobe(ctx, R, lw);
  else if (body === 'lilyDress') drawLilyDress(ctx, R, lw);
  else {
    ctx.save();
    ctx.fillStyle = shade(col, 0.78);
    rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); ctx.fill();
    ctx.save();
    rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); ctx.clip();
    ctx.fillStyle = shade(col, 0.55); ctx.fillRect(-R, R * 0.42, R * 2, R);
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(-R, R * 0.42, R * 2, 2);
    ctx.restore();
    rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); ink(ctx, lw);
    if (b.hero.id !== 'support') detailTorso(ctx, b.hero.id, R, col, lw);
    ctx.save(); ctx.translate(0, R * 0.2); ctx.scale(face, 1);
    drawEmblem(ctx, b.hero.id === 'blaster' ? 'Урон' : b.hero.cls, R * 0.17);
    ctx.restore();
    ctx.restore();
  }
}

/* Голова в своих осях: центр головы, уже отзеркалена. Три слоя по порядку:
   затылок, лицо, шапка. pdx/pdy — куда косятся зрачки. */
function drawNape(ctx, b, hr, col, lw, t) {
  const sk = b.skin;
  if (sk.bulb) drawBulbGlow(ctx, hr, t);
  if (sk.crown === 'rays') drawSunRays(ctx, hr, lw);
  if (sk.eyes === 'cat') drawEars(ctx, hr, col, lw);
  if (sk.hat === 'frostHood') drawFrostHoodBack(ctx, hr, lw);   // капюшон Мороза — за лицом
  if (sk.eyes === 'ferry') drawBraids(ctx, hr, lw, t, sk.hair);
  else if (sk.hair) drawHairBack(ctx, hr, lw, sk.hair);   // вихры на затылке — до круга головы
}

/* Черты лица есть только у бойцов без своего особого лица. */
const plainFace = (b) => b.hero.id !== 'support' && b.hero.id !== 'assassin' &&
  !['cat', 'captain', 'harbor', 'bugler', 'ferry', 'screen', 'hermit'].includes(b.skin.eyes);

function drawFace(ctx, b, hr, col, tone, lw, pdx, pdy, t, blow) {
  const sk = b.skin;
  const cat = sk.eyes === 'cat', captain = sk.eyes === 'captain';
  const bugler = sk.eyes === 'bugler', ferry = sk.eyes === 'ferry';
  if (sk.head === 'egg') eggHead(ctx, hr);
  else if (sk.head === 'block') blockHead(ctx, hr);
  else circ(ctx, 0, 0, hr);
  ctx.fillStyle = tone; ctx.fill(); ink(ctx, lw);
  ctx.fillStyle = 'rgba(255,255,255,.2)';
  ctx.beginPath(); ctx.ellipse(-hr * 0.3, -hr * 0.42, hr * 0.45, hr * 0.28, -0.5, 0, Math.PI * 2); ctx.fill();
  if (cat) drawCatFace(ctx, hr, lw, pdx, pdy, sk.stripe, sk.muzzle);
  else if (captain) drawCaptainFace(ctx, hr, lw, pdx, pdy);
  else if (sk.eyes === 'harbor') drawHarborFace(ctx, hr, lw, pdx, pdy);
  else if (ferry) drawFerryFace(ctx, hr, lw, pdx, pdy);
  else if (sk.eyes === 'hermit') drawHermitFace(ctx, hr, lw, pdx, pdy);
  else if (sk.eyes === 'screen') drawScreenFace(ctx, hr, lw, pdx, pdy, TH.eyeWhite, TH.pupil, sk.screen);
  else if (bugler) drawBuglerFace(ctx, hr, lw, pdx, pdy, tone, Math.min(1, blow * 1.6));
  else if (b.hero.id === 'assassin') detailFace(ctx, b.hero.id, hr, col, lw, pdx, pdy);
  else if (sk.eyes === 'weepy') drawWeepyEyes(ctx, hr, pdx, pdy, lw, t);
  else drawEyes(ctx, sk.eyes, hr, pdx, pdy, lw);
  if (sk.body === 'robe' || sk.blush) drawBlush(ctx, hr, lw);
  if (sk.bulb) drawBulbFace(ctx, hr, lw);
  // у Нилла лицо своё (усталое, со слезами) — общие черты его бы «развеселили»
  if (plainFace(b) && sk.eyes !== 'weepy') detailFeatures(ctx, b.hero.id, hr, col, lw, pdx, pdy);
}

function drawHeadTop(ctx, b, hr, col, lw, t) {
  const sk = b.skin;
  if (sk.hairCap) drawHairCap(ctx, hr, lw, sk.hairCap, !!sk.hairLong);   // волосы из-под шапки (render/hair.js)
  if (sk.hat === 'beskozyrka') drawBeskozyrka(ctx, hr, lw);
  else if (sk.hat === 'captainCap') drawCaptainCap(ctx, hr, lw);
  else if (sk.hat === 'haloGlow') drawHaloGlow(ctx, hr, lw, t);
  else if (sk.hat === 'witch') drawWitchHat(ctx, hr, lw);
  else if (sk.hat === 'hardhat') drawHardhat(ctx, hr, lw, t);
  else if (sk.hat === 'frostHood') drawFrostHoodTop(ctx, hr, lw, t);
  else if (sk.hat === 'swampHat') drawSwampHat(ctx, hr, lw, t, sk.hair);
  else if (sk.hat === 'dotBandana') {
    // чуб и прядь у виска — поверх лица, но под банданой
    if (sk.hair) drawHairFront(ctx, hr, lw, sk.hair);
    drawDotBandana(ctx, hr, lw, t);
  }
  // скины (heroes/skins.js)
  else if (sk.hat === 'bucket') {
    if (sk.hair) drawHairFront(ctx, hr, lw, sk.hair);
    drawBucket(ctx, hr, lw, t);
  }
  else if (sk.hat === 'dixie') drawDixie(ctx, hr, lw);
  else if (sk.hat === 'souwester') drawSouwester(ctx, hr, lw);
  else if (sk.hat === 'sunHood') drawSunHood(ctx, hr, lw);
  else if (sk.hat === 'lampshade') drawLampshade(ctx, hr, lw);
  else if (sk.hat === 'harborCap') drawHarborCap(ctx, hr, lw);
  else if (sk.hat === 'fireHelmet') drawFireHelmet(ctx, hr, lw);
  else if (sk.hat === 'diverGoggles') drawDiverGoggles(ctx, hr, lw);
  else if (sk.hat === 'bearskin') drawBearskin(ctx, hr, lw);
  else if (sk.hat === 'teslaTop') drawTeslaTop(ctx, hr, lw);
  else if (sk.hat === 'reaperHood') drawReaperHood(ctx, hr, lw);
  else if (sk.hat === 'weldMask') drawWeldMask(ctx, hr, lw);
  else if (sk.hat === 'auroraCrown') drawAuroraCrown(ctx, hr, lw, t);
  else if (sk.hat === 'partyCone') drawPartyCone(ctx, hr, lw, t);
  else if (sk.hat === 'moonHat') drawMoonHat(ctx, hr, lw);
  else if (sk.hat === 'sallet') drawSallet(ctx, hr, lw);
  else if (sk.hat === 'rangerHat') drawRangerHat(ctx, hr, lw);
  else if (sk.hat === 'lilyHat') {
    if (sk.hair) drawHairFront(ctx, hr, lw, sk.hair);
    drawLilyHat(ctx, hr, lw);
  }
  else if (sk.hat === 'shako') {
    if (sk.hair) drawHairFront(ctx, hr, lw, sk.hair);
    drawShako(ctx, hr, lw);
  }
  else drawHat(ctx, sk.hat, hr, col, lw);
  /* Детали шапки бойца (гребень Брана, молния Вольта) — только к его
     собственной шапке: на каске скина они висели бы чужой нашивкой. */
  if (plainFace(b) && sk.hat === b.hero.skin.hat) detailHat(ctx, b.hero.id, hr, col, lw);
}

/* Оружие в осях прицела. side — в какую сторону смотрит боец. */
function drawArm(ctx, b, col, lw, t, side, blow, look = 0) {
  const wpn = b.skin.wpn;
  if (wpn === 'tray') drawTray(ctx, R * 0.75, lw);
  else if (wpn === 'crystalStaff') drawCrystalStaff(ctx, R * 0.85, lw);
  else if (wpn === 'anchor') drawAnchor(ctx, R * 0.85, lw, b.skin.anchorKind);
  else if (wpn === 'drumLauncher') drawDrumLauncher(ctx, R, lw);
  else if (wpn === 'frostStaff') drawFrostStaff(ctx, R, lw);
  /* флажки на горне висят книзу: смотрит влево — кадр отзеркален по вертикали */
  else if (wpn === 'lanternPole') drawLanternPole(ctx, R * 0.85, lw, t, side);
  else if (wpn === 'horn') drawHorn(ctx, R * 0.85, lw, t, side, blow, b.skin.hornKind);
  // скины (heroes/skins.js)
  else if (wpn === 'basket') drawBasket(ctx, R * 0.75, lw);
  else if (wpn === 'lantern') drawLantern(ctx, R * 0.85, lw);
  else if (wpn === 'lamp') drawLamp(ctx, R * 0.85, lw);
  else if (wpn === 'coilRod') drawCoilRod(ctx, R * 0.85, lw);
  else if (wpn === 'sickle') drawSickle(ctx, R * 0.85, lw);
  else if (wpn === 'torchGun') drawTorchGun(ctx, R * 0.85, lw);
  else if (wpn === 'auroraStaff') drawAuroraStaff(ctx, R, lw);
  else if (wpn === 'fireworkLauncher') drawFireworkLauncher(ctx, R, lw);
  else if (wpn === 'moonScale') { ctx.rotate(-look); drawMoonScale(ctx, R * 0.85, lw, t); }
  else if (wpn === 'lotusPole') drawLotusPole(ctx, R * 0.85, lw, t, side);
  else if (wpn === 'crossbow') drawCrossbow(ctx, R * 0.95, lw);
  else if (wpn === 'longbow') drawLongbow(ctx, R * 0.85, lw);
  // коромысло весов держат ровно: отменяем поворот на прицел, иначе чашка и флакон кувыркаются
  else if (wpn === 'scaleBeam') { ctx.rotate(-look); drawScaleBeam(ctx, R * 0.85, lw, t); }
  else drawWeapon(ctx, wpn, R * 0.85, col, lw, !!b.skin.gilt);
  if (b.hero.id === 'assassin' && wpn === 'dagger') detailWeapon(ctx, b.hero.id, R * 0.85, lw);
}

/**
 * Рисует бойца целиком. (x, y) — интерполированная позиция в мире.
 * `sprites` — брать неподвижные части из атласа (бой); без него всё
 * рисуется вживую (меню, портреты).
 */
export function drawHero(ctx, b, x, y, t, opacity = 1, sprites = false) {
  const S = b.r / R;
  const lw = TH.ow / S;
  const look = b.lookAt ?? b.aim;   // во время замаха боец смотрит за оружием
  const dir = { x: Math.cos(look), y: Math.sin(look) };
  const face = b.facing;
  const step = b.moving ? Math.sin(b.walkT * 2.4) * 2.4 : 0;
  let bob = b.moving ? Math.abs(Math.sin(b.walkT * 2.4)) * 1.2 : Math.sin(t * 2.2 + x * 0.01) * 1.0;
  // на метле боец висит над землёй: приподнимаем корпус, тень остаётся внизу
  if (b.brooming) bob += R * 0.4 + Math.sin(t * 4) * 1.4;
  const col = colorOf(b);
  const cat = b.skin.eyes === 'cat';   // Коржик: хвост, уши, лапы и своя форма
  /* Кожа. У большинства голова и руки окрашены цветом бойца; у Трубика
     цвет — латунь горна для ауры и команды, а лицо и руки телесные. */
  const tone = b.skin.tone ?? col;
  /* Сила сигнала горна от 1 до 0: щёки надуты, раструб раздут, флажки
     трепещут. Остальным всегда ноль. */
  const blow = b.hornT > 0 ? b.hornT / (b.hornDur || 1) : 0;

  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x, y - bob * S);
  /* Резкость — до масштаба бойца и той же формулой, что в warmHeroSprites:
     разойдись они на ошибку округления, атлас перепекался бы каждый кадр. */
  const atlas = sprites && !OWN_FIGURE.has(b.skin.eyes) ? heroAtlas(b, spriteRes(ctx, S)) : null;
  ctx.scale(S, S);
  ctx.lineJoin = 'round';

  /* тень */
  ctx.fillStyle = TH.shadow;
  ctx.beginPath(); ctx.ellipse(2, R * 0.98 + bob, R * 0.95, R * 0.4, 0, 0, Math.PI * 2); ctx.fill();

  /* аура временного баффа урона */
  if (b.buffT > 0) {
    ctx.save();
    ctx.globalAlpha = (0.30 + Math.sin(t * 16) * 0.16) * opacity;
    ctx.strokeStyle = col;
    ctx.lineWidth = 3.5 / S;
    circ(ctx, 0, R * 0.35, R * 1.3); ctx.stroke();
    ctx.globalAlpha = 0.16 * opacity;
    ctx.fillStyle = col;
    circ(ctx, 0, R * 0.35, R * 1.3); ctx.fill();
    ctx.restore();
  }

  /* Ускорение (Импульс): искры у ног. Видно обеим сторонам — иначе
     ускорение решало бы погоню втихую. */
  if (b.hasteT > 0 && b.hasteKind === 'march') {
    ctx.save();
    ctx.globalAlpha *= opacity;
    drawMarch(ctx, R, b.hasteT, t, face, lw);
    ctx.restore();
  } else if (b.hasteT > 0) {
    ctx.save();
    ctx.strokeStyle = '#fff36b'; ctx.lineWidth = 2.2 / S; ctx.lineCap = 'round';
    ctx.globalAlpha = Math.min(1, b.hasteT * 3) * opacity;
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + i * 2.1;
      const px = Math.cos(a) * R * 1.05, py = R * 0.85 + Math.sin(a) * R * 0.35;
      ctx.beginPath();
      ctx.moveTo(px - 3, py - 3); ctx.lineTo(px, py); ctx.lineTo(px - 1, py + 1.5); ctx.lineTo(px + 3, py + 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* Мира и Алиса — свои фигуры целиком: общие слои им не подходят. */
  if (b.skin.eyes === 'mira') {
    drawMiraBody(ctx, b, t, look, step, lw);
    if (b.sleepT > 0) drawSleep(ctx, b, t);
    if (b.markT > 0) drawMark(ctx, R, b.markT, t);
    ctx.restore();
    return;
  }
  if (b.skin.eyes === 'alice') {
    drawAliceBody(ctx, b, t, look, step, lw);
    if (b.sleepT > 0) drawSleep(ctx, b, t);
    if (b.markT > 0) drawMark(ctx, R, b.markT, t);
    ctx.restore();
    return;
  }

  /* аксессуар за спиной */
  const st = atlas?.st;
  if (b.skin.acc === 'tail') {
    const mv = b.moving ? 1 : 0;
    if (atlas) blit(ctx, atlas, 'tail' + face + mv, TAIL_SWAY[mv], t);
    else { ctx.save(); ctx.scale(face, 1); drawTail(ctx, R, col, lw, t, b.moving, b.skin.stripe); ctx.restore(); }
  } else if (atlas) {
    // метла за спиной уезжает под бойца на супере
    if (!(b.skin.acc === 'broomSlung' && b.brooming)) {
      ctx.save(); ctx.translate(0, -R * 0.15); blit(ctx, atlas, 'back' + face + ((b.skin.acc === 'moonCloak' ? b.brooming : b.frogOut) ? 1 : 0), st.back, t); ctx.restore();
    }
  } else {
    ctx.save(); ctx.translate(0, -R * 0.15); ctx.scale(face, 1);
    drawBack(ctx, b, col, lw, t);
    ctx.restore();
  }

  /* метла супера: рисуется до ног, чтобы боец сидел на ней верхом */
  if (b.brooming) drawBroomMount(ctx, R, lw, face, t, b.skin.acc === 'moonCloak');

  /* ноги */
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(s * R * 0.38, R * 0.8 + s * step);
    if (atlas) blit(ctx, atlas, 'leg' + (s < 0 ? 0 : 1));
    else { ctx.fillStyle = legColor(b, s < 0 ? 0 : 1); drawLeg(ctx, lw); }
    ctx.restore();
  }

  if (atlas) blit(ctx, atlas, 'torso' + face);
  else drawTorso(ctx, b, col, lw, face);

  /* голова: не вращается, лишь наклон к прицелу и зеркалирование */
  const hx = dir.x * 2.0, hy = dir.y * 1.6, hr = headR(b), hyBase = -R * (cat ? 0.92 : 0.98);
  ctx.save();
  ctx.translate(hx, hyBase + hy);
  if (atlas) blit(ctx, atlas, 'nape' + face, st.nape, t);
  else { ctx.save(); ctx.scale(face, 1); drawNape(ctx, b, hr, col, lw, t); ctx.restore(); }
  // лицо Трубика, пока он трубит, — вживую: щёки надуваются
  if (atlas && st.face !== false && blow === 0) {
    const i = ((Math.round(look / TAU * HEAD_DIRS) % HEAD_DIRS) + HEAD_DIRS) % HEAD_DIRS;
    blit(ctx, atlas, 'face' + face + i);
  } else {
    ctx.save(); ctx.scale(face, 1);
    drawFace(ctx, b, hr, col, tone, lw, dir.x * face * 2.6, dir.y * 2.2, t, blow);
    ctx.restore();
  }
  if (atlas) blit(ctx, atlas, 'hat' + face, st.hat, t);
  else { ctx.save(); ctx.scale(face, 1); drawHeadTop(ctx, b, hr, col, lw, t); ctx.restore(); }
  ctx.restore();

  /* руки и оружие — единственное, что реально следует за прицелом */
  const recoil = b.recoil * 3;
  ctx.save();
  ctx.translate(dir.x * (R * 0.45 - recoil), dir.y * (R * 0.45 - recoil) + R * 0.15);
  ctx.rotate(look);
  const side = dir.x < 0 ? -1 : 1;
  if (atlas && st.wpn !== false && blow === 0) {
    const wpn = b.skin.wpn;
    // коромысло весов держат ровно — поворот на прицел отменяется, как и вживую
    if (wpn === 'scaleBeam' || wpn === 'moonScale') ctx.rotate(-look);
    blit(ctx, atlas, 'wpn' + (wpn === 'horn' ? side : 1), st.wpn, t);
  } else drawArm(ctx, b, col, lw, t, side, blow, look);
  ctx.restore();
  const hand = b.skin.hands ?? tone;
  ctx.fillStyle = hand;
  for (const s of [-1, 1]) {
    const ax = dir.x * (R * 0.5 - recoil) - dir.y * R * 0.42 * s;
    const ay = dir.y * (R * 0.5 - recoil) + dir.x * R * 0.42 * s + R * 0.2;
    if (atlas) { ctx.save(); ctx.translate(ax, ay); blit(ctx, atlas, 'hand'); ctx.restore(); }
    else { circ(ctx, ax, ay, R * 0.25); ctx.fill(); ink(ctx, lw * 0.85); }
    if (cat) { drawPawPad(ctx, ax + dir.x * 1.5, ay + dir.y * 1.5, R, b.skin.muzzle); ctx.fillStyle = hand; }
  }

  /* вспышка при попадании */
  if (b.hitFlash > 0) {
    ctx.globalAlpha = Math.min(0.75, b.hitFlash * 4) * opacity;
    ctx.fillStyle = '#ffffff';
    circ(ctx, hx, hyBase + hy, hr); ctx.fill();
    rr(ctx, -R * 0.72, -R * 0.12, R * 1.44, R * 1.02, R * 0.5); ctx.fill();
    ctx.globalAlpha = opacity;
  }

  if (b.sleepT > 0) drawSleep(ctx, b, t);
    if (b.markT > 0) drawMark(ctx, R, b.markT, t);
  ctx.restore();
}

/**
 * Сон (Колыбельная Миры): над головой всплывают «z», вокруг — сиреневая
 * пыль. Видно всем одинаково: своим — что врага можно обходить, чужим —
 * что напарник выключен, а не завис. Пока сон крепкий, «z» три; разбуженный
 * (досыпает sleepWake) — одна, бледнее: удар уже прошёл, бить второй раз
 * ради побудки незачем.
 */
function drawSleep(ctx, b, t) {
  const deep = b.sleepT > (b.sleepWake ?? 0);
  ctx.save();
  ctx.fillStyle = 'rgba(217, 204, 255, .22)';
  ctx.beginPath(); ctx.ellipse(0, R * 0.2, R * 1.25, R * 1.45, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = t * 1.3 + i * 1.26;
    const px = Math.cos(a) * R * 1.15, py = R * 0.3 + Math.sin(a) * R * 0.9;
    ctx.fillStyle = 'rgba(241, 233, 255, .85)';
    circ(ctx, px, py, 1.2); ctx.fill();
  }
  ctx.font = 'bold 15px ' + TH.font;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = TH.outline; ctx.lineJoin = 'round';
  const n = deep ? 3 : 1;
  for (let i = 0; i < n; i++) {
    const k = (t * 0.8 + i / 3) % 1;
    ctx.globalAlpha = (deep ? 1 : 0.55) * Math.min(1, (1 - k) * 2.2);
    ctx.save();
    // сбоку от головы, а не над ней: сверху их закрыли бы полоска здоровья и ник
    ctx.translate(R * 1.25 + k * R * 0.7, -R * 1.0 - k * R * 1.2);
    ctx.scale(0.7 + k * 0.5, 0.7 + k * 0.5);
    ctx.strokeText('z', 0, 0);
    ctx.fillStyle = '#e8dcff'; ctx.fillText('z', 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/* Подписи над бойцом — испечёнными копиями (render/label.js): их по две-три
   на бойца, и обводка каждой на телефоне стоила заметной доли кадра. */
const HP_LABEL = labelStyle({ font: 'bold 12px ' + TH.font, stroke: TH.outline, width: 3.5, baseline: 'middle' });
const nameStyle = (fill) => {
  const st = labelStyle({ font: 'bold 14px ' + TH.font, fill, stroke: TH.outline, width: 4.5 });
  st.left = labelStyle({ font: 'bold 14px ' + TH.font, fill, stroke: TH.outline, width: 4.5, align: 'left' });
  return st;
};
const NAME = nameStyle('#ffffff');
const NAME_ME = nameStyle(TH.accent);
const CARRY_GEM = labelStyle({ font: 'bold 14px ' + TH.font, fill: TH.gem, stroke: TH.outline, width: 4.5, align: 'left' });
const CARRY_CUBE = labelStyle({ font: 'bold 14px ' + TH.font, fill: TH.cube, stroke: TH.outline, width: 4.5, align: 'left' });

/** Полоска здоровья, кубы силы и заряд супера над бойцом. */
export function drawHeroBars(ctx, b, x, y, opacity = 1) {
  ctx.save();
  ctx.globalAlpha *= opacity;
  // у игрока под полоской ещё лежат патроны, поэтому его блок поднят выше
  const top = y - b.r * (b.isPlayer ? 3.15 : 2.75);
  const bw = 62, bh = 15, rad = 7.5;

  ctx.fillStyle = TH.hpBack;
  rr(ctx, x - bw / 2, top, bw, bh, rad); ctx.fill();
  // свой — зелёный, союзник — синий, чужой — красный: в командном режиме
  // цвет полоски отвечает на вопрос «стрелять или нет» быстрее любого ника
  const friendlyHeal = b.regenerating && (b.isPlayer || b.ally);
  ctx.fillStyle = friendlyHeal ? TH.healText
    : (b.isPlayer ? TH.hpAlly : (b.ally ? TH.hpTeam : TH.hpEnemy));
  rr(ctx, x - bw / 2, top, bw * hpRatio(b), bh, rad); ctx.fill();
  rr(ctx, x - bw / 2, top, bw, bh, rad); ink(ctx, 2.6);

  // точное здоровье прямо в полоске — и у себя, и у противников
  drawLabel(ctx, String(Math.max(0, Math.ceil(b.hp))), x, top + bh / 2 + 0.5, HP_LABEL);

  // патроны — только у игрока, у врагов их не видно
  if (b.isPlayer) {
    const n = b.ammoMax, pw = 12, gap = 3, ph = 7;
    const total = n * pw + (n - 1) * gap;
    const ax = x - total / 2, ay = top + bh + 4;
    const glow = b.hero.ammoGlow?.(b);   // особый бросок готов — патроны жёлтые, а не обычного акцента
    for (let i = 0; i < n; i++) {
      const bx = ax + i * (pw + gap);
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      rr(ctx, bx, ay, pw, ph, 3); ctx.fill();
      if (i < b.ammo) {
        ctx.fillStyle = glow ? '#ffe83a' : TH.accent;
        rr(ctx, bx + 1.5, ay + 1.5, pw - 3, ph - 3, 2); ctx.fill();
      } else if (i === b.ammo && b.ammo < b.ammoMax) {
        const k = clamp(b.reloadT / reloadTime(b), 0, 1);
        ctx.fillStyle = 'rgba(255,210,63,.55)';
        rr(ctx, bx + 1.5, ay + 1.5, (pw - 3) * k, ph - 3, 2); ctx.fill();
      }
    }
  }

  /* Шкала звёздной силы над здоровьем — только у игрока: это его подсказка,
     когда выстрел будет сильнее, а противнику она выдала бы тот же момент. */
  const charge = b.isPlayer ? b.hero.chargeBar?.(b) : null;
  let lift = 0;
  if (charge) {
    lift = 9;
    const cy = top - 9, ch = 6;
    const full = charge.k >= 1;
    ctx.save();
    ctx.globalAlpha *= charge.alpha;
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    rr(ctx, x - bw / 2, cy, bw, ch, 3); ctx.fill();
    /* Сияние полной шкалы — полупрозрачной подложкой шире самой шкалы,
       а не shadowBlur: размытие тени на телефоне стоит как пол-кадра. */
    if (full) {
      ctx.fillStyle = 'rgba(255,243,107,.35)';
      rr(ctx, x - bw / 2 - 4, cy - 4, bw + 8, ch + 8, 7); ctx.fill();
    }
    ctx.fillStyle = full ? '#fff36b' : '#e0b43a';
    rr(ctx, x - bw / 2, cy, Math.max(ch, bw * charge.k), ch, 3); ctx.fill();
    rr(ctx, x - bw / 2, cy, bw, ch, 3); ink(ctx, 2);
    ctx.restore();
  }

  /* Щит — отдельной полоской над здоровьем, а не продолжением зелёной: на
     полном здоровье ей больше некуда расти, а именно тогда он и появляется.
     Меряется той же шкалой, что здоровье, — по длине видно, сколько ещё
     ударов он съест. Виден всем: щит меняет решение «добивать или нет»
     у противника ровно так же, как цифра здоровья. */
  if (b.shield > 0) {
    const sy = top - 9 - lift, sh = 6;
    ctx.fillStyle = '#d8c6ff';
    rr(ctx, x - bw / 2, sy, Math.max(sh, bw * Math.min(1, b.shield / b.maxHp)), sh, 3); ctx.fill();
    ink(ctx, 2);
    lift += 9;
  }

  // ник над полоской: бойцы одного класса выглядят одинаково, различаем по имени
  // кристаллы важнее кубов: по этой цифре и выбирают, кого убивать первым
  const carry = b.gems > 0 ? ' ◆' + b.gems : (b.cubes > 0 ? ' ◆' + b.cubes : '');
  const ny = top - 6 - lift;
  const nameSt = b.isPlayer ? NAME_ME : NAME;
  if (!carry) {
    drawLabel(ctx, b.name, x, ny, nameSt);
  } else {
    // ник и груз — одной строкой по центру, поэтому обе части ставятся слева
    const carrySt = b.gems > 0 ? CARRY_GEM : CARRY_CUBE;
    const wName = labelWidth(b.name, nameSt.left);
    const nx = x - (wName + labelWidth(carry, carrySt)) / 2;
    drawLabel(ctx, b.name, nx, ny, nameSt.left);
    drawLabel(ctx, carry, nx + wName, ny, carrySt);
  }

  ctx.restore();
}

/* Сколько висит пин над бойцом. Хватает, чтобы прочитать реакцию на бегу,
   и не так долго, чтобы облачко закрывало полоску здоровья соседу. */
export const PIN_SHOW = 2.4;
const PIN_POP = 0.18;
const PIN_FADE = 0.3;

/**
 * Пин в облачке над ником. `b.pin` — { id, at }: `at` в секундах того же
 * времени `t`, что приходит в отрисовку, — пин живёт в реальном времени,
 * а не в игровом, и не замирает на паузе после гола.
 */
export function drawPinBubble(ctx, b, x, y, t, opacity = 1) {
  if (!b.pin) return;
  const age = t - b.pin.at;
  if (age < 0 || age > PIN_SHOW) return;
  const k = clamp(age / PIN_POP, 0, 1);
  const pop = 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
  const fade = clamp((PIN_SHOW - age) / PIN_FADE, 0, 1);
  const rad = 22;
  // над ником: тот поднят над полоской, а у игрока полоска выше из-за патронов
  const top = y - b.r * (b.isPlayer ? 3.15 : 2.75) - 26;

  ctx.save();
  ctx.globalAlpha *= opacity * fade;
  ctx.translate(x, top);
  ctx.scale(pop, pop);
  ctx.beginPath();
  ctx.moveTo(-7, -rad * 0.4);
  ctx.lineTo(0, 0);
  ctx.lineTo(7, -rad * 0.4);
  ctx.arc(0, -rad - 6, rad, Math.PI * 0.35, Math.PI * 0.65, true);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ink(ctx, 3);
  circ(ctx, 0, -rad - 6, rad);
  ctx.fill();
  ink(ctx, 3);
  drawPin(ctx, b.pin.id, -rad * 0.86, -rad - 6 - rad * 0.86, rad * 1.72);
  ctx.restore();
}
