import React, { useMemo } from "react";

import { RECENT_PROJECTS_DISPLAY_LIMIT } from "../../../lib";

import { useInspirationMasonryColumns } from "../hooks/useInspirationMasonryColumns";

const PROJECT_SKELETON_COUNT = RECENT_PROJECTS_DISPLAY_LIMIT;

/** 瀑布流占位高度池（循环使用，保证各列高度错落） */
const INSPIRATION_SKELETON_BASE_HEIGHTS = [
  168, 224, 192, 256, 176, 208, 184, 240, 196, 216, 172, 228, 188, 204, 236,
  200, 248, 180, 220, 194,
] as const;

/** 灵感瀑布流骨架块总数（5 列时约每列 6 块） */
const INSPIRATION_SKELETON_TILE_COUNT = 30;

const INSPIRATION_TAB_SKELETON_WIDTHS = [52, 72, 64, 80, 56] as const;

type InspirationSkeletonTile = {
  id: string;
  height: number;
};

/** 最近项目横向列表骨架（「新建项目」卡保留，右侧滚动区使用） */
export const HomeProjectsSkeleton: React.FC = () => (
  <>
    {Array.from({ length: PROJECT_SKELETON_COUNT }, (_, index) => (
      <div
        key={index}
        className="home-entry-projects__card home-entry-projects__card--skeleton"
        aria-hidden
      >
        <div className="home-entry-skeleton__project-thumb home-entry-skeleton__bone" />
        <div className="home-entry-skeleton__project-meta">
          <div className="home-entry-skeleton__project-line home-entry-skeleton__bone" />
          <div className="home-entry-skeleton__project-line home-entry-skeleton__project-line--short home-entry-skeleton__bone" />
        </div>
      </div>
    ))}
  </>
);

/** 项目列表页网格骨架（数量与首页最近项目一致） */
export const HomeItemsGridSkeleton: React.FC = () => (
  <>
    {Array.from({ length: PROJECT_SKELETON_COUNT }, (_, index) => (
      <div
        key={index}
        className="home-entry-projects__card home-entry-projects__card--skeleton"
        aria-hidden
      >
        <div className="home-entry-skeleton__project-thumb home-entry-skeleton__bone" />
        <div className="home-entry-skeleton__project-meta">
          <div className="home-entry-skeleton__project-line home-entry-skeleton__bone" />
          <div className="home-entry-skeleton__project-line home-entry-skeleton__project-line--short home-entry-skeleton__bone" />
        </div>
      </div>
    ))}
  </>
);

/** 灵感发现瀑布流骨架（切换分类时使用，不含 tabs） */
export const HomeInspirationGridSkeleton: React.FC = () => {
  const skeletonTiles = useMemo<InspirationSkeletonTile[]>(
    () =>
      Array.from({ length: INSPIRATION_SKELETON_TILE_COUNT }, (_, index) => ({
        id: String(index),
        height:
          INSPIRATION_SKELETON_BASE_HEIGHTS[
            index % INSPIRATION_SKELETON_BASE_HEIGHTS.length
          ],
      })),
    [],
  );
  const { gridRef, columns } = useInspirationMasonryColumns(
    skeletonTiles,
    (tile) => tile.height,
  );

  return (
    <div
      ref={gridRef}
      className="home-entry-inspiration__grid"
      aria-busy="true"
      aria-label="灵感内容加载中"
    >
      {columns.map((columnTiles, columnIndex) => (
        <div key={columnIndex} className="home-entry-inspiration__column">
          {columnTiles.map((tile) => (
            <div
              key={tile.id}
              className="home-entry-skeleton__inspiration-tile home-entry-skeleton__bone"
              style={{ height: tile.height }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

/** 灵感发现：分类 tabs + 瀑布流骨架 */
export const HomeInspirationSkeleton: React.FC = () => {
  const skeletonTiles = useMemo<InspirationSkeletonTile[]>(
    () =>
      Array.from({ length: INSPIRATION_SKELETON_TILE_COUNT }, (_, index) => ({
        id: String(index),
        height:
          INSPIRATION_SKELETON_BASE_HEIGHTS[
            index % INSPIRATION_SKELETON_BASE_HEIGHTS.length
          ],
      })),
    [],
  );
  const { gridRef, columns } = useInspirationMasonryColumns(
    skeletonTiles,
    (tile) => tile.height,
  );

  return (
    <div
      className="home-entry-skeleton__inspiration"
      aria-busy="true"
      aria-label="灵感内容加载中"
    >
      <div
        className="home-entry-inspiration__tabs home-entry-inspiration__tabs--skeleton"
        aria-hidden
      >
        {INSPIRATION_TAB_SKELETON_WIDTHS.map((width, index) => (
          <span
            key={index}
            className="home-entry-skeleton__tab home-entry-skeleton__bone"
            style={{ width }}
          />
        ))}
      </div>
      <div ref={gridRef} className="home-entry-inspiration__grid" aria-hidden>
        {columns.map((columnTiles, columnIndex) => (
          <div key={columnIndex} className="home-entry-inspiration__column">
            {columnTiles.map((tile) => (
              <div
                key={tile.id}
                className="home-entry-skeleton__inspiration-tile home-entry-skeleton__bone"
                style={{ height: tile.height }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
