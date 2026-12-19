import gameData from '../game-data';
import { pickGraphics } from '../graphics-pick.ts';

const data = (gameData as unknown as { graphicsPick: Parameters<typeof pickGraphics>[0]['data'] }).graphicsPick;
const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1';
const pick = (f: object) => pickGraphics({ data, ...f });
const NV = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)';
const UHD = 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)';

describe('graphicsPick (game-data rules.graphicsPick)', () => {
  test('software GPUs, little memory or few cores → low', () => {
    for (const g of ['Google SwiftShader', 'llvmpipe (LLVM 15)', 'Mesa softpipe', 'lavapipe', 'Microsoft Basic Render Driver', 'Software Renderer']) {
      expect(pick({ memory: 8, cores: 16, gpuName: g, ua: WIN }).level).toBe('low');
    }
    expect(pick({ memory: 2, cores: 8, gpuName: NV, ua: WIN })).toEqual({ level: 'low', why: 'low-memory' });
    expect(pick({ memory: 0.5, cores: 8, gpuName: NV, ua: WIN }).level).toBe('low');
    expect(pick({ memory: 8, cores: 4, gpuName: NV, ua: WIN })).toEqual({ level: 'low', why: 'low-cores' });
    expect(pick({ memory: 8, cores: 2, gpuName: NV, ua: ANDROID }).level).toBe('low');
  });
  test('top phone GPUs with 8 cores → high; mid or older ones, few cores or little memory → medium', () => {
    expect(pick({ cores: 8, gpuName: 'ANGLE (Qualcomm, Adreno (TM) 840, OpenGL ES 3.2)', ua: ANDROID, touch: true })).toEqual({ level: 'high', why: 'strong-phone' });
    expect(pick({ cores: 8, gpuName: 'qualcomm adreno-8xx', ua: ANDROID, touch: true }).level).toBe('high');
    expect(pick({ memory: 8, cores: 8, gpuName: 'Adreno (TM) 740', ua: ANDROID }).level).toBe('high');
    expect(pick({ memory: 8, cores: 8, gpuName: 'Mali-G720-Immortalis MC12', ua: ANDROID }).level).toBe('high');
    for (const g of ['Adreno (TM) 640', 'Adreno (TM) 725', 'Adreno (TM) 619', 'Mali-G57 MC2', 'Mali-G710 MC10']) {
      expect(pick({ memory: 8, cores: 8, gpuName: g, ua: ANDROID }).level).toBe('medium');
    }
    expect(pick({ memory: 4, cores: 8, gpuName: 'Adreno (TM) 840', ua: ANDROID }).level).toBe('medium');
  });
  test('iPhone: the 14 Pro screen or bigger at 3x → high; older iPhones and every iPad → medium', () => {
    for (const [w, h] of [[393, 852], [430, 932], [402, 874], [440, 956]]) expect(pick({ ua: IPHONE, gpuName: 'Apple GPU', screenW: w, screenH: h, dpr: 3 })).toEqual({ level: 'high', why: 'new-iphone' });
    for (const [w, h, r] of [[390, 844, 3], [375, 812, 3], [414, 896, 2], [375, 667, 2], [428, 926, 3]]) expect(pick({ ua: IPHONE, screenW: w, screenH: h, dpr: r }).level).toBe('medium');
    expect(pick({ ua: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15', screenW: 1024, screenH: 1366, dpr: 2 }).level).toBe('medium');
  });
  test('Android, touch → medium', () => {
    expect(pick({ memory: 8, cores: 8, gpuName: 'ANGLE (Qualcomm, Adreno (TM) 650, OpenGL ES 3.2)', ua: ANDROID, touch: true })).toEqual({ level: 'medium', why: 'android' });
    expect(pick({ memory: 8, cores: 8, gpuName: NV, ua: WIN, touch: true }).level).toBe('medium');
  });
  test('PC: weak integrated GPU or memory <= 4 → medium; strong everything → high', () => {
    expect(pick({ memory: 8, cores: 8, gpuName: UHD, ua: WIN })).toEqual({ level: 'medium', why: 'weak-gpu' });
    expect(pick({ memory: 8, cores: 12, gpuName: 'Intel(R) HD Graphics 4000', ua: WIN }).why).toBe('weak-gpu');
    expect(pick({ memory: 8, cores: 12, gpuName: 'ANGLE (Intel, Intel(R) Graphics, D3D11)', ua: WIN }).why).toBe('weak-gpu');
    expect(pick({ memory: 4, cores: 8, gpuName: NV, ua: WIN })).toEqual({ level: 'medium', why: 'mid-memory' });
    expect(pick({ memory: 8, cores: 8, gpuName: NV, ua: WIN })).toEqual({ level: 'high', why: 'strong' });
    expect(pick({ memory: 8, cores: 16, gpuName: 'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11)', ua: WIN }).level).toBe('high');
    expect(pick({ memory: 8, cores: 7, gpuName: NV, ua: WIN }).level).toBe('medium');
  });
  test('integrated or entry GPUs that look strong → medium (weak-gpu); discrete ones still high', () => {
    for (const g of ['ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11)', 'ANGLE (AMD, AMD Radeon(TM) RX Vega 11 Graphics Direct3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11)', 'ANGLE (NVIDIA, NVIDIA GeForce GT 710 Direct3D11)']) {
      expect(pick({ memory: 8, cores: 8, gpuName: g, ua: WIN })).toEqual({ level: 'medium', why: 'weak-gpu' });
    }
    expect(pick({ memory: 8, cores: 8, gpuName: 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)', ua: WIN }).level).toBe('high');
    expect(pick({ memory: 8, cores: 8, gpuName: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 Direct3D11)', ua: WIN }).level).toBe('high');
  });
  test('a missing or empty pattern in game-data matches nothing', () => {
    expect(pick({ memory: 8, cores: 8, gpuName: NV, ua: WIN, data: { ...data, iosUa: '' } }).level).toBe('high');
  });
  test('Intel Iris Xe is not "weak" but not strong either → medium', () => {
    expect(pick({ memory: 8, cores: 8, gpuName: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', ua: WIN })).toEqual({ level: 'medium', why: 'default' });
  });
  test('Apple Silicon in Chrome counts as strong', () => {
    expect(pick({ memory: 8, cores: 8, gpuName: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', ua: MAC_CHROME, maxTouchPoints: 0 }).level).toBe('high');
  });
  test('nothing measurable → medium: iOS, an iPad calling itself a Mac, Safari Mac, empty readings', () => {
    expect(pick({ cores: 2, gpuName: 'Apple GPU', ua: IPHONE, touch: true })).toEqual({ level: 'medium', why: 'ios' });
    expect(pick({ cores: 2, gpuName: 'Apple GPU', ua: MAC_SAFARI, maxTouchPoints: 5, touch: true })).toEqual({ level: 'medium', why: 'ios' });
    expect(pick({ cores: 4, gpuName: 'Apple GPU', ua: MAC_SAFARI, maxTouchPoints: 0 })).toEqual({ level: 'medium', why: 'safari-mac' });
    expect(pick({ ua: '' }).level).toBe('medium');
    expect(pick({ memory: undefined, cores: 0, gpuName: '', ua: WIN }).level).toBe('medium');
    expect(pick({ memory: null, cores: null, gpuName: null, ua: null }).level).toBe('medium');
  });
  test('memory not reported (Firefox) never makes high', () => {
    expect(pick({ cores: 16, gpuName: NV, ua: WIN }).level).toBe('medium');
  });
  test('a broken pattern in the data never throws', () => {
    expect(pick({ memory: 8, cores: 8, gpuName: NV, ua: WIN, data: { ...data, strongGpu: '(' } }).level).toBe('medium');
  });
});
