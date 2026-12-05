"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action";
import { revalidatePublicMenu } from "@/server/public/revalidate";
import { requireRestaurantAdmin } from "@/server/auth/session";
import * as menu from "@/server/services/menu";
import { deleteImage, saveImage } from "@/server/storage/images";
import { ValidationError } from "@/server/errors";

type In<F extends (...a: never[]) => unknown> = Parameters<F>[1];

function revalidateMenus(restaurantId: string, menuId?: string) {
  revalidatePath("/panel/menuler");
  if (menuId) revalidatePath(`/panel/menuler/${menuId}`);
  revalidatePublicMenu(restaurantId);
}

export async function createMenuAction(input: In<typeof menu.createMenu>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const m = await menu.createMenu(ctx, input);
    revalidateMenus(ctx.restaurantId);
    return { id: m.id };
  });
}

export async function renameMenuAction(menuId: string, input: { name: string }) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.renameMenu(ctx, menuId, input);
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

export async function deleteMenuAction(menuId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.deleteMenu(ctx, menuId);
    revalidateMenus(ctx.restaurantId);
  });
}

export async function createCategoryAction(input: In<typeof menu.createCategory>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.createCategory(ctx, input);
    revalidateMenus(ctx.restaurantId, input.menuId);
  });
}

export async function updateCategoryAction(menuId: string, categoryId: string, input: { name?: string; isVisible?: boolean }) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.updateCategory(ctx, categoryId, input);
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

export async function deleteCategoryAction(menuId: string, categoryId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.deleteCategory(ctx, categoryId);
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

export async function reorderCategoriesAction(menuId: string, orderedIds: string[]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.reorderCategories(ctx, { parentId: menuId, orderedIds });
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

export async function createMenuItemAction(menuId: string, input: In<typeof menu.createMenuItem>) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const item = await menu.createMenuItem(ctx, input);
    revalidateMenus(ctx.restaurantId, menuId);
    return { id: item.id };
  });
}

export async function updateMenuItemAction(
  menuId: string,
  itemId: string,
  input: Parameters<typeof menu.updateMenuItem>[2],
) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.updateMenuItem(ctx, itemId, input);
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

export async function moveMenuItemAction(menuId: string, itemId: string, categoryId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.moveMenuItem(ctx, itemId, categoryId);
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

export async function reorderMenuItemsAction(menuId: string, categoryId: string, orderedIds: string[]) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.reorderMenuItems(ctx, { parentId: categoryId, orderedIds });
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

export async function deleteMenuItemAction(menuId: string, itemId: string) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    await menu.deleteMenuItem(ctx, itemId);
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

/** FormData: file (görsel) — boş gönderilirse görsel kaldırılır. */
export async function setMenuItemImageAction(menuId: string, itemId: string, formData: FormData) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const file = formData.get("file");
    let path: string | null = null;
    if (file instanceof File && file.size > 0) {
      path = await saveImage(ctx.restaurantId, "items", file);
    } else if (file !== null && !(file instanceof File)) {
      throw new ValidationError("Geçersiz dosya");
    }
    try {
      await menu.setMenuItemImage(ctx, itemId, path);
    } catch (error) {
      await deleteImage(path); // kayda bağlanamayan dosyayı bırakma
      throw error;
    }
    revalidateMenus(ctx.restaurantId, menuId);
  });
}

/** FormData: file (görsel) — boş gönderilirse kategori görseli kaldırılır. */
export async function setCategoryImageAction(menuId: string, categoryId: string, formData: FormData) {
  const ctx = await requireRestaurantAdmin();
  return runAction(async () => {
    const file = formData.get("file");
    let path: string | null = null;
    if (file instanceof File && file.size > 0) {
      path = await saveImage(ctx.restaurantId, "items", file);
    } else if (file !== null && !(file instanceof File)) {
      throw new ValidationError("Geçersiz dosya");
    }
    try {
      await menu.setCategoryImage(ctx, categoryId, path);
    } catch (error) {
      await deleteImage(path);
      throw error;
    }
    revalidateMenus(ctx.restaurantId, menuId);
    revalidatePath("/panel/gorunum");
  });
}
