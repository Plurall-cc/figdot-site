// SPDX-FileCopyrightText: 2026 Pierre-Louis Rolle
// SPDX-License-Identifier: AGPL-3.0-or-later
// A setting the author made by hand, which the drawing cannot take: the reason, written for them, is shown as it is (status 400), in the editor and by
// an assistant. An error of another kind is for the log, and the author reads a general sentence.
export const refuse = words => { throw Object.assign(new Error(words), { status: 400 }); };
