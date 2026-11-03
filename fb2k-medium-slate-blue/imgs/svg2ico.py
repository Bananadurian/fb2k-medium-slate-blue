#!/usr/bin/env python3
"""
svg2ico.py — 将 SVG 转换为多尺寸 ICO 文件
依赖：resvg（路径在下方 Config 中配置，无需加入 PATH）

用法:
  python svg2ico.py input.svg                 # → 同目录、同名 .ico
  python svg2ico.py input.svg out.ico         # → 指定文件
  python svg2ico.py input.svg out_dir/        # → 指定目录（保留原文件名）
  python svg2ico.py input_dir                 # 批量：每个 svg → 同目录同名 .ico
  python svg2ico.py input_dir out_dir         # 批量：统一输出到 out_dir（平铺）

选项:
  -f, --force   目标已存在或批内重名时强制覆盖（默认跳过）
  -h, --help    显示帮助
"""

import struct
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

# ================= 配置区域 =================
@dataclass
class Config:
    resvg_path: str = r"C:\MySoftwarePortableLib\resvg-win64\resvg.exe"

CFG = Config()
# ============================================

SIZES = [16, 24, 32, 48, 64, 128, 256]


# ---------- 渲染与打包（同前，略作精简） ----------

def render_svg_to_png(svg_path: Path, size: int, out_path: Path) -> None:
    cmd = [CFG.resvg_path, "--width", str(size), "--height", str(size),
           str(svg_path), str(out_path)]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        raise RuntimeError(f"resvg 渲染 {size}x{size} 失败: "
                           f"{r.stderr.decode(errors='replace').strip()}")


def build_ico(png_files: list[Path], sizes: list[int], ico_path: Path) -> None:
    png_datas = [p.read_bytes() for p in png_files]
    n = len(png_datas)
    entries, offset = b"", 6 + n * 16
    for data, size in zip(png_datas, sizes):
        b = 0 if size == 256 else size
        entries += struct.pack("<BBBBHHII", b, b, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    with open(ico_path, "wb") as f:
        f.write(struct.pack("<HHH", 0, 1, n))
        f.write(entries)
        for d in png_datas:
            f.write(d)


def convert_one(svg_path: Path, ico_path: Path) -> None:
    ico_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmpdir:
        pngs = []
        for size in SIZES:
            p = Path(tmpdir) / f"icon_{size}.png"
            render_svg_to_png(svg_path, size, p)
            pngs.append(p)
        build_ico(pngs, SIZES, ico_path)


def check_resvg() -> None:
    exe = CFG.resvg_path
    if not Path(exe).is_file():
        print(f"错误: 找不到 resvg: {exe}\n"
              f"       请修改脚本顶部 Config.resvg_path。", file=sys.stderr)
        sys.exit(1)
    try:
        subprocess.run([exe, "--version"], check=True, capture_output=True)
    except Exception as e:
        print(f"错误: 无法执行 resvg ({exe}): {e}", file=sys.stderr)
        sys.exit(1)


# ---------- 参数解析 ----------

def parse_args(argv: list[str]) -> tuple[list[str], bool]:
    force, pos = False, []
    for a in argv:
        if a in ("-f", "--force"):
            force = True
        elif a in ("-h", "--help"):
            print(__doc__.strip())
            sys.exit(0)
        elif a.startswith("-") and a != "-":
            print(f"未知参数: {a}", file=sys.stderr)
            sys.exit(2)
        else:
            pos.append(a)
    if len(pos) not in (1, 2):
        print("用法: python svg2ico.py <input.svg|input_dir> [output] [-f]",
              file=sys.stderr)
        sys.exit(2)
    return pos, force


def resolve_file_output(svg: Path, out_arg: Path | None) -> Path:
    if out_arg is None:
        return svg.with_suffix(".ico")
    if out_arg.is_dir() or str(out_arg).endswith(("/", "\\")):
        return out_arg / svg.with_suffix(".ico").name
    return out_arg


# ---------- 主流程 ----------

def main():
    pos, force = parse_args(sys.argv[1:])
    inp = Path(pos[0])
    out_arg = Path(pos[1]) if len(pos) == 2 else None

    if not inp.exists():
        print(f"错误: 路径不存在: {inp}", file=sys.stderr)
        sys.exit(1)

    check_resvg()

    # ---------- 单文件 ----------
    if inp.is_file():
        ico = resolve_file_output(inp, out_arg)
        if ico.exists() and not force:
            print(f"[SKIP] 已存在: {ico}（使用 -f 覆盖）")
            return
        try:
            convert_one(inp, ico)
        except Exception as e:
            print(f"错误: {e}", file=sys.stderr)
            sys.exit(1)
        print(f"完成 → {ico}")
        return

    # ---------- 文件夹 ----------
    svg_files = sorted(inp.rglob("*.svg"))
    if not svg_files:
        print(f"错误: {inp} 下未找到 .svg 文件", file=sys.stderr)
        sys.exit(1)
    if out_arg is not None:
        out_arg.mkdir(parents=True, exist_ok=True)

    print(f"批量转换 {len(svg_files)} 个 SVG"
          + (f" → {out_arg}" if out_arg else "（各自输出到同目录）")
          + ("  [force]" if force else ""))
    print("-" * 60)

    seen: dict[Path, Path] = {}   # 目标路径 → 首个来源
    ok = skip = fail = 0
    for svg in svg_files:
        ico = (out_arg / svg.with_suffix(".ico").name) if out_arg \
            else svg.with_suffix(".ico")

        # 检查 1：批内重名（多个源映射到同一目标）
        if ico in seen:
            msg = f"批内冲突: {svg} 与 {seen[ico]} 都映射到 {ico}"
            if force:
                print(f"  [CONFLICT] {msg}，force 覆盖")
            else:
                print(f"  [CONFLICT] {msg}，跳过")
                skip += 1
                continue
        else:
            seen[ico] = svg

        # 检查 2：目标文件已存在
        if ico.exists() and not force:
            print(f"  [SKIP]   已存在: {ico}")
            skip += 1
            continue

        try:
            convert_one(svg, ico)
            ok += 1
            print(f"  [OK]     {svg}  →  {ico}")
        except Exception as e:
            fail += 1
            print(f"  [FAIL]   {svg}: {e}", file=sys.stderr)

    print("-" * 60)
    print(f"完成：成功 {ok}，跳过 {skip}，失败 {fail}")
    sys.exit(0 if fail == 0 else 1)


if __name__ == "__main__":
    main()