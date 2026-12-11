-- Arsenal Suite v13 | Delta iOS | Roblox Arsenal | Luau (executor-side)
-- Refactor of v12: one snapshot per frame, one guarded Heartbeat dispatcher, data-driven menu.

local session = getgenv()
if session.__arsenal12 then
    warn("[as13] v12 is still loaded - press UNLOAD in v12 first")
    return
end
if session.__arsenal_unload then pcall(session.__arsenal_unload) end

local Players = game:GetService("Players")
local RS = game:GetService("RunService")
local UIS = game:GetService("UserInputService")
local WS = game:GetService("Workspace")
local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local lp = Players.LocalPlayer
local Camera = WS.CurrentCamera

------------------------------------------------------------------------
-- CONFIG (runtime toggles) and TUNING (constants, not exposed in the menu)
------------------------------------------------------------------------
local cfg = {
    aim = false, aim_mode = "hard", aim_bone = "Head", aim_soft_fov = 80,
    aim_team_check = true, aim_sticky = true, aim_skip_fly = true, aim_max_height = 40,
    predict_ms = 120, lock_fire = false, lock_fire_ms = 40,
    silent = false, silent_fov = 1500,
    trigger = false, trigger_delay = 0.05,
    aura = false, aura_range = 15, aura_delay = 0.1,
    autoshoot = false, auto_range = 500, auto_delay = 0.03,
    tpkill = false, tpkill_dist = 5,
    rage = false, rage_spin = 70, rage_cam = 50, rage_delay = 0.02, rage_range = 1500,
    esp = false, esp_team_check = true, esp_max_dist = 1500, chams = false,
    fly = false, fly_speed = 60,
    spin = false, spin_speed = 40,
    cam_spin = false, cam_spin_speed = 25,
    inf_jump = false, jump_power = 55,
    bhop = false,
    walk = false, walk_value = 32,
    anti_afk = false,
}

local K = {
    HARD_FOV_PX = 9999,
    SOFT_ALPHA = 0.5,
    SOFT_RELEASE_MULT = 1.5,
    SWIPE_CANCEL_DEG = 2,      -- camera moved more than this per frame: user is swiping, drop the lock
    SWIPE_RESUME_DEG = 0.5,    -- camera calmer than this: lock may resume
    MAX_PREDICT_SPEED = 150,   -- studs/s cap for lead calculation (flingers, teleporting targets)
    FLY_GROUND_RAY = 10,
    FLY_FALL_SPEED = -25,
    FLY_AIR_SECONDS = 2,
    FLY_CHECK_INTERVAL = 0.1,
    TRIGGER_RANGE = 800,
    JUMP_DEBOUNCE = 0.15,
    TPKILL_RANGE = 2000,
}

local PURPLE = Color3.fromRGB(90, 50, 200)
local LILAC = Color3.fromRGB(180, 130, 255)
local RED = Color3.fromRGB(200, 50, 50)
local PANEL_BG = Color3.fromRGB(16, 16, 20)
local ROW_BG = Color3.fromRGB(24, 24, 30)
local OFF_BG = Color3.fromRGB(60, 60, 70)

local conns = {}
local function track(c) conns[#conns + 1] = c return c end

local warned = {}
local function guarded(name, fn)
    return function(...)
        local ok, err = pcall(fn, ...)
        if not ok and not warned[name] then
            warned[name] = true
            warn("[as13] " .. name .. ": " .. tostring(err))
        end
    end
end

------------------------------------------------------------------------
-- PER-FRAME SNAPSHOT: one pass over Players, everything else reads from it
------------------------------------------------------------------------
local me = {char = nil, hum = nil, hrp = nil, alive = false}
local roster = {}             -- [Player] = persistent entry {player, char, bones}
local live = {}               -- array of entries for living other players this frame
local live_by_player = {}     -- [Player] = entry (only if live this frame)

local function snapshot()
    Camera = WS.CurrentCamera or Camera

    local c = lp.Character
    local h = c and c:FindFirstChildOfClass("Humanoid")
    local r = c and c:FindFirstChild("HumanoidRootPart")
    me.char, me.hum, me.hrp = c, h, r
    me.alive = h ~= nil and r ~= nil and h.Health > 0

    table.clear(live)
    table.clear(live_by_player)
    for _, p in ipairs(Players:GetPlayers()) do
        if p ~= lp then
            local ch = p.Character
            local hum = ch and ch:FindFirstChildOfClass("Humanoid")
            local hrp = ch and ch:FindFirstChild("HumanoidRootPart")
            if hum and hrp and hum.Health > 0 then
                local e = roster[p]
                if not e or e.char ~= ch then
                    e = {player = p, char = ch, bones = {}}
                    roster[p] = e
                end
                e.hum, e.hrp = hum, hrp
                e.foe = (lp.Team == nil) or (p.Team ~= lp.Team)
                live[#live + 1] = e
                live_by_player[p] = e
            end
        end
    end
end

local function hostile(e) return e.foe or not cfg.aim_team_check end

local function bone_of(e, name)
    local b = e.bones[name]
    if b and b.Parent then return b end
    b = e.char:FindFirstChild(name, true)
    e.bones[name] = b
    return b
end

local ray_params = RaycastParams.new()
ray_params.FilterType = Enum.RaycastFilterType.Exclude
local fly_cache = {}

-- grounded or falling: not a flyer; airborne without falling for FLY_AIR_SECONDS: flyer
local function is_flying(e)
    local t = os.clock()
    local st = fly_cache[e.player]
    if not st or st.char ~= e.char then
        st = {char = e.char, checked = -1, since = nil, value = false}
        fly_cache[e.player] = st
    end
    if t - st.checked < K.FLY_CHECK_INTERVAL then return st.value end
    st.checked = t
    ray_params.FilterDescendantsInstances = {e.char}
    local ground = WS:Raycast(e.hrp.Position, Vector3.new(0, -K.FLY_GROUND_RAY, 0), ray_params)
    if ground or e.hrp.AssemblyLinearVelocity.Y < K.FLY_FALL_SPEED then
        st.since, st.value = nil, false
    else
        st.since = st.since or t
        st.value = t - st.since > K.FLY_AIR_SECONDS
    end
    return st.value
end

local function target_ok(e)
    if cfg.aim_skip_fly and is_flying(e) then return false end
    if me.hrp and (e.hrp.Position.Y - me.hrp.Position.Y) > cfg.aim_max_height then return false end
    return true
end

local function viewport_center()
    return Vector2.new(Camera.ViewportSize.X / 2, Camera.ViewportSize.Y / 2)
end

local function screen_dist(part)
    local s, on = Camera:WorldToViewportPoint(part.Position)
    if not on then return nil end
    return (Vector2.new(s.X, s.Y) - viewport_center()).Magnitude
end

-- nearest hostile target to screen center inside max_px; returns entry, bone
local function pick_screen(max_px)
    local best, best_bone, best_d = nil, nil, max_px
    for _, e in ipairs(live) do
        if hostile(e) and target_ok(e) then
            local b = bone_of(e, cfg.aim_bone)
            if b then
                local d = screen_dist(b)
                if d and d < best_d then best, best_bone, best_d = e, b, d end
            end
        end
    end
    return best, best_bone
end

-- lead point: bone + velocity * predict_ms (speed capped)
local function aim_point(e, bone)
    local v = e.hrp.AssemblyLinearVelocity
    if v.Magnitude > K.MAX_PREDICT_SPEED then v = v.Unit * K.MAX_PREDICT_SPEED end
    return bone.Position + v * (cfg.predict_ms / 1000)
end

------------------------------------------------------------------------
-- WEAPON BACKEND
-- Unverified for Arsenal: assumes the equipped Tool carries a Fire/Shoot remote.
-- Use the PROBE button (MISC) to dump what the build really exposes, then set FIRE.override.
------------------------------------------------------------------------
local FIRE = {
    remote_names = {"Fire", "fire", "Shoot", "shoot", "MouseEvent"},
    allow_activate_fallback = true,   -- Tool:Activate() when no remote is found (does not take a position)
    override = nil,                   -- function(tool, pos) -> boolean ; unset until verified
}
local remote_cache = setmetatable({}, {__mode = "k"})

local function find_remote(tool)
    local c = remote_cache[tool]
    if c ~= nil then return c or nil end
    for _, n in ipairs(FIRE.remote_names) do
        local r = tool:FindFirstChild(n, true)
        if r and (r:IsA("RemoteEvent") or r:IsA("RemoteFunction")) then
            remote_cache[tool] = r
            return r
        end
    end
    remote_cache[tool] = false
    return nil
end

local function fire_tool(pos)
    local tool = me.char and me.char:FindFirstChildOfClass("Tool")
    if not tool then return false end
    if FIRE.override then
        local ok, res = pcall(FIRE.override, tool, pos)
        return ok and res == true
    end
    local r = find_remote(tool)
    if r then
        if r:IsA("RemoteEvent") then
            r:FireServer(pos)
        else
            task.spawn(r.InvokeServer, r, pos)
        end
        return true
    end
    if FIRE.allow_activate_fallback then
        tool:Activate()
        return true
    end
    return false
end

local function ensure_tool()
    if not me.char or me.char:FindFirstChildOfClass("Tool") then return end
    local bp = lp:FindFirstChildOfClass("Backpack")
    local tool = bp and bp:FindFirstChildOfClass("Tool")
    if tool and me.hum then me.hum:EquipTool(tool) end
end

------------------------------------------------------------------------
-- SILENT AIM HOOK (installed once per executor session, shared state survives re-execution)
-- Unverified: only effective if Arsenal reads Mouse.Hit.
------------------------------------------------------------------------
local state = session.__as12_state
if not state then
    state = {silent_pos = nil, hooked = false}
    session.__as12_state = state
end
if not state.hooked and hookmetamethod and newcclosure then
    pcall(function()
        local mouse = lp:GetMouse()
        local old
        old = hookmetamethod(game, "__index", newcclosure(function(self, key)
            local pos = state.silent_pos
            if pos and key == "Hit" and self == mouse and not (checkcaller and checkcaller()) then
                return CFrame.new(pos)
            end
            return old(self, key)
        end))
        state.hooked = true
    end)
end
local silent_available = state.hooked

------------------------------------------------------------------------
-- GUI ROOT, HUD, FOV CIRCLE, TOAST
------------------------------------------------------------------------
local gui = Instance.new("ScreenGui")
gui.Name = "_as13"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
do
    local ok, container = pcall(function() return gethui and gethui() end)
    gui.Parent = (ok and container) or lp:WaitForChild("PlayerGui")
end

local esp_folder = Instance.new("Folder")
esp_folder.Parent = gui

local hud = Instance.new("TextLabel")
hud.Size = UDim2.new(0, 200, 0, 22)
hud.AnchorPoint = Vector2.new(0.5, 0)
hud.Position = UDim2.new(0.5, 0, 0, 8)
hud.BackgroundColor3 = PANEL_BG
hud.BackgroundTransparency = 0.25
hud.BorderSizePixel = 0
hud.TextColor3 = LILAC
hud.Font = Enum.Font.GothamBold
hud.TextSize = 12
hud.Visible = false
Instance.new("UICorner", hud).CornerRadius = UDim.new(0, 6)
hud.Parent = gui

local circle = Instance.new("Frame")
circle.AnchorPoint = Vector2.new(0.5, 0.5)
circle.Position = UDim2.new(0.5, 0, 0.5, 0)
circle.BackgroundTransparency = 1
circle.Visible = false
Instance.new("UICorner", circle).CornerRadius = UDim.new(1, 0)
do
    local cs = Instance.new("UIStroke", circle)
    cs.Color = LILAC
    cs.Thickness = 1.5
    cs.Transparency = 0.4
end
circle.Parent = gui

local current_toast = nil
local function toast(text)
    if current_toast then current_toast:Destroy() end
    local t = Instance.new("TextLabel")
    t.Size = UDim2.new(0, 200, 0, 26)
    t.AnchorPoint = Vector2.new(0.5, 0)
    t.Position = UDim2.new(0.5, 0, 0, 36)
    t.BackgroundColor3 = PANEL_BG
    t.BackgroundTransparency = 0.1
    t.BorderSizePixel = 0
    t.Text = text
    t.TextColor3 = Color3.new(1, 1, 1)
    t.Font = Enum.Font.GothamBold
    t.TextSize = 12
    Instance.new("UICorner", t).CornerRadius = UDim.new(0, 6)
    local st = Instance.new("UIStroke", t)
    st.Color = PURPLE
    st.Thickness = 1
    t.Parent = gui
    current_toast = t
    task.delay(1.2, function()
        if t.Parent then
            TweenService:Create(t, TweenInfo.new(0.5), {BackgroundTransparency = 1, TextTransparency = 1}):Play()
            TweenService:Create(st, TweenInfo.new(0.5), {Transparency = 1}):Play()
        end
    end)
    task.delay(1.8, function() if t.Parent then t:Destroy() end end)
end

local menu_open = false

------------------------------------------------------------------------
-- AIMBOT (render step after the camera script; pauses on swipe, camera spin and rage)
------------------------------------------------------------------------
local aim_target, aim_paused = nil, false   -- aim_target is a roster entry
local touch_set, touching = {}, false
local last_nat = Camera.CFrame              -- camera CFrame as the game set it, before our write

track(UIS.TouchStarted:Connect(function(t) touch_set[t] = true touching = true end))
track(UIS.TouchEnded:Connect(function(t)
    touch_set[t] = nil
    touching = next(touch_set) ~= nil
end))
track(UIS.WindowFocusReleased:Connect(function()
    table.clear(touch_set)
    touching = false
end))

local function prune_touches()
    for t in pairs(touch_set) do
        if t.UserInputState == Enum.UserInputState.End or t.UserInputState == Enum.UserInputState.Cancel then
            touch_set[t] = nil
        end
    end
    touching = next(touch_set) ~= nil
end

local function angle_between(a, b)
    return math.deg(math.acos(math.clamp(a.LookVector:Dot(b.LookVector), -1, 1)))
end

local function aim_step()
    local nat = Camera.CFrame
    local swipe = angle_between(last_nat, nat)
    last_nat = nat

    local soft = cfg.aim_mode == "soft"
    local show_circle = cfg.aim and soft and not menu_open and not cfg.cam_spin and not cfg.rage
    circle.Visible = show_circle
    if show_circle then
        local d = cfg.aim_soft_fov * 2
        circle.Size = UDim2.new(0, d, 0, d)
    end

    prune_touches()

    if not cfg.aim or not touching or menu_open or not me.alive or cfg.cam_spin or cfg.rage then
        if not touching then aim_target, aim_paused = nil, false end
        hud.Visible = false
        return
    end

    if aim_target and swipe > K.SWIPE_CANCEL_DEG then
        aim_target, aim_paused = nil, true
        hud.Visible = false
        return
    end
    if aim_paused then
        if swipe < K.SWIPE_RESUME_DEG then
            aim_paused = false
        else
            hud.Visible = false
            return
        end
    end

    if aim_target then
        local e = live_by_player[aim_target.player]
        if not cfg.aim_sticky or e ~= aim_target or not hostile(e) or not target_ok(e) then
            aim_target = nil
        elseif soft then
            local b = bone_of(e, cfg.aim_bone)
            local d = b and screen_dist(b)
            if not d or d > cfg.aim_soft_fov * K.SOFT_RELEASE_MULT then aim_target = nil end
        end
    end

    if not aim_target then
        aim_target = pick_screen(soft and cfg.aim_soft_fov or K.HARD_FOV_PX)
    end

    local b = aim_target and bone_of(aim_target, cfg.aim_bone)
    if not b then
        aim_target = nil
        hud.Visible = false
        return
    end

    local goal = CFrame.lookAt(nat.Position, aim_point(aim_target, b))
    Camera.CFrame = soft and nat:Lerp(goal, K.SOFT_ALPHA) or goal

    hud.Text = "LOCK: " .. aim_target.player.DisplayName
    hud.Visible = true
end

-- Camera spin. If the camera script rewrites the CFrame every frame, a constant offset would
-- not spin, so the yaw is accumulated; if our write persists, the CFrame itself is rotated.
local spin_yaw, last_written = 0, nil
local function camspin_step()
    if not (cfg.cam_spin or cfg.rage) or menu_open or not me.alive then
        spin_yaw, last_written = 0, nil
        return
    end
    local cf = Camera.CFrame
    local step = math.rad(cfg.rage and cfg.rage_cam or cfg.cam_spin_speed)
    local yaw
    if last_written and cf == last_written then
        yaw = step
    else
        spin_yaw = spin_yaw + step
        yaw = spin_yaw
    end
    local out = CFrame.new(cf.Position) * CFrame.Angles(0, yaw, 0) * (cf - cf.Position)
    Camera.CFrame = out
    last_written = out
end

RS:BindToRenderStep("as13_snap", Enum.RenderPriority.First.Value, guarded("snapshot", snapshot))
RS:BindToRenderStep("as13_aim", Enum.RenderPriority.Camera.Value + 1, guarded("aim", aim_step))
RS:BindToRenderStep("as13_camspin", Enum.RenderPriority.Camera.Value + 2, guarded("camspin", camspin_step))
snapshot()

------------------------------------------------------------------------
-- COMBAT STEPS (Heartbeat)
------------------------------------------------------------------------
local silent_step, trigger_step, aura_step, autoshoot_step, lock_fire_step, tpkill_step

silent_step = function()
    if not cfg.silent or not me.alive then state.silent_pos = nil return end
    local e, b = pick_screen(cfg.silent_fov)
    state.silent_pos = e and aim_point(e, b) or nil
end

local trigger_params = RaycastParams.new()
trigger_params.FilterType = Enum.RaycastFilterType.Exclude
local last_trig = 0
trigger_step = function()
    if not cfg.trigger or not me.alive then return end
    local t = os.clock()
    if t - last_trig < cfg.trigger_delay then return end
    trigger_params.FilterDescendantsInstances = {me.char}
    local res = WS:Raycast(Camera.CFrame.Position, Camera.CFrame.LookVector * K.TRIGGER_RANGE, trigger_params)
    if not res then return end
    local model = res.Instance:FindFirstAncestorOfClass("Model")
    local p = model and Players:GetPlayerFromCharacter(model)
    local e = p and live_by_player[p]
    if e and hostile(e) and fire_tool(res.Position) then last_trig = t end
end

local last_aura = 0
aura_step = function()
    if not cfg.aura or not me.alive then return end
    if os.clock() - last_aura < cfg.aura_delay then return end
    for _, e in ipairs(live) do
        if hostile(e) and (e.hrp.Position - me.hrp.Position).Magnitude <= cfg.aura_range then
            if fire_tool(e.hrp.Position) then
                last_aura = os.clock()
                return
            end
        end
    end
end

local last_auto = 0
autoshoot_step = function()
    if not (cfg.autoshoot or cfg.rage) or not me.alive then return end
    local t = os.clock()
    if t - last_auto < (cfg.rage and cfg.rage_delay or cfg.auto_delay) then return end
    if cfg.rage then ensure_tool() end
    local best, best_d = nil, cfg.rage and cfg.rage_range or cfg.auto_range
    for _, e in ipairs(live) do
        if hostile(e) then
            local b = bone_of(e, cfg.aim_bone)
            if b then
                local d = (b.Position - me.hrp.Position).Magnitude
                if d < best_d then best, best_d = b, d end
            end
        end
    end
    if best and fire_tool(best.Position) then last_auto = t end
end

local last_lf = 0
lock_fire_step = function()
    if not (cfg.lock_fire and cfg.aim) or not aim_target or menu_open then return end
    if live_by_player[aim_target.player] ~= aim_target then return end
    local t = os.clock()
    if t - last_lf < cfg.lock_fire_ms / 1000 then return end
    local b = bone_of(aim_target, cfg.aim_bone)
    if b and fire_tool(aim_point(aim_target, b)) then last_lf = t end
end

tpkill_step = function()
    if not cfg.tpkill or not me.alive then return end
    local best, best_d = nil, K.TPKILL_RANGE
    for _, e in ipairs(live) do
        if hostile(e) then
            local d = (e.hrp.Position - me.hrp.Position).Magnitude
            if d < best_d then best, best_d = e.hrp, d end
        end
    end
    if best then
        local pos = best.Position - best.CFrame.LookVector * cfg.tpkill_dist
        me.hrp.CFrame = CFrame.lookAt(pos, best.Position)
        me.hrp.AssemblyLinearVelocity = Vector3.zero
    end
end

------------------------------------------------------------------------
-- ESP + CHAMS
------------------------------------------------------------------------
local AMBER = Color3.fromRGB(255, 200, 0)
local ESP_RED = Color3.fromRGB(255, 40, 40)
local ESP_GREEN = Color3.fromRGB(40, 255, 40)

local esp_cache, cham_cache = {}, {}

local function make_esp(p)
    local bb = Instance.new("BillboardGui")
    bb.AlwaysOnTop = true
    bb.Size = UDim2.new(4, 0, 5.5, 0)
    bb.StudsOffset = Vector3.new(0, 0.5, 0)
    bb.LightInfluence = 0

    local box = Instance.new("Frame", bb)
    box.Size = UDim2.new(1, 0, 1, 0)
    box.BackgroundTransparency = 1
    box.BorderSizePixel = 0
    local bs = Instance.new("UIStroke", box)
    bs.Color = ESP_RED
    bs.Thickness = 1.5

    local nm = Instance.new("TextLabel", bb)
    nm.Size = UDim2.new(1, 0, 0, 14)
    nm.Position = UDim2.new(0, 0, 0, -16)
    nm.BackgroundTransparency = 1
    nm.TextColor3 = Color3.new(1, 1, 1)
    nm.TextStrokeTransparency = 0.3
    nm.TextScaled = true
    nm.Font = Enum.Font.GothamBold

    local hbg = Instance.new("Frame", bb)
    hbg.Size = UDim2.new(0.06, 0, 1, 0)
    hbg.Position = UDim2.new(-0.1, 0, 0, 0)
    hbg.BackgroundColor3 = Color3.fromRGB(30, 30, 30)
    hbg.BorderSizePixel = 0
    local hf = Instance.new("Frame", hbg)
    hf.Size = UDim2.new(1, 0, 1, 0)
    hf.AnchorPoint = Vector2.new(0, 1)
    hf.Position = UDim2.new(0, 0, 1, 0)
    hf.BorderSizePixel = 0

    local dt = Instance.new("TextLabel", bb)
    dt.Size = UDim2.new(1, 0, 0, 12)
    dt.Position = UDim2.new(0, 0, 1, 2)
    dt.BackgroundTransparency = 1
    dt.TextColor3 = Color3.fromRGB(200, 200, 200)
    dt.TextStrokeTransparency = 0.4
    dt.TextScaled = true
    dt.Font = Enum.Font.Gotham

    bb.Parent = esp_folder
    local x = {gui = bb, name = nm, fill = hf, dist = dt, stroke = bs, name_txt = "", dist_txt = ""}
    esp_cache[p] = x
    return x
end

local function clear_esp(p)
    local x = esp_cache[p]
    if x then x.gui:Destroy() esp_cache[p] = nil end
end

local function clear_cham(p)
    local h = cham_cache[p]
    if h then h:Destroy() cham_cache[p] = nil end
end

local function visual_wanted(e)
    return not cfg.esp_team_check or e.foe
end

local function esp_step()
    for p in pairs(esp_cache) do
        local e = live_by_player[p]
        if not cfg.esp or not e or not visual_wanted(e) then clear_esp(p) end
    end
    for p in pairs(cham_cache) do
        local e = live_by_player[p]
        if not cfg.chams or not e or not visual_wanted(e) then clear_cham(p) end
    end

    for _, e in ipairs(live) do
        if visual_wanted(e) then
            if cfg.esp then
                local x = esp_cache[e.player] or make_esp(e.player)
                local fl = is_flying(e)
                local name_txt = e.player.DisplayName .. (fl and " [FLY]" or "")
                if x.name_txt ~= name_txt then x.name_txt, x.name.Text = name_txt, name_txt end
                local fr = math.clamp(e.hum.Health / math.max(e.hum.MaxHealth, 1), 0, 1)
                x.fill.Size = UDim2.new(1, 0, fr, 0)
                x.fill.Position = UDim2.new(0, 0, 1 - fr, 0)
                x.fill.BackgroundColor3 = Color3.new(1 - fr, fr, 0)
                local d = me.hrp and math.floor((e.hrp.Position - me.hrp.Position).Magnitude) or 0
                local dist_txt = d .. "m"
                if x.dist_txt ~= dist_txt then x.dist_txt, x.dist.Text = dist_txt, dist_txt end
                x.stroke.Color = fl and AMBER or (e.foe and ESP_RED or ESP_GREEN)
                x.gui.Adornee = e.hrp
                x.gui.Enabled = d <= cfg.esp_max_dist
            end
            if cfg.chams then
                local h = cham_cache[e.player]
                if not h or not h.Parent then
                    h = Instance.new("Highlight")
                    h.FillColor = ESP_RED
                    h.OutlineColor = Color3.new(1, 1, 1)
                    h.FillTransparency = 0.5
                    h.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
                    h.Parent = esp_folder
                    cham_cache[e.player] = h
                end
                h.Adornee = e.char
            end
        end
    end
end

------------------------------------------------------------------------
-- MOVEMENT
------------------------------------------------------------------------
-- Fly: CFrame based, thumbstick direction plus camera pitch for height.
local fly_conn = nil

local function stop_fly()
    if fly_conn then fly_conn:Disconnect() fly_conn = nil end
    local hum = lp.Character and lp.Character:FindFirstChildOfClass("Humanoid")
    if hum then hum.PlatformStand = false end
end

local function start_fly()
    if fly_conn then return end
    local hum = lp.Character and lp.Character:FindFirstChildOfClass("Humanoid")
    if not hum then return end
    hum.PlatformStand = true

    fly_conn = RS.RenderStepped:Connect(function(dt)
        local r = lp.Character and lp.Character:FindFirstChild("HumanoidRootPart")
        local h = lp.Character and lp.Character:FindFirstChildOfClass("Humanoid")
        if not r or not h then stop_fly() return end

        local move = h.MoveDirection
        local look = WS.CurrentCamera.CFrame.LookVector
        local flat = Vector3.new(look.X, 0, look.Z)
        local dir = Vector3.zero
        if move.Magnitude > 0.05 then
            local fwd = flat.Magnitude > 0 and move:Dot(flat.Unit) or 0
            dir = move + Vector3.new(0, look.Y * fwd, 0)
            if dir.Magnitude > 0 then dir = dir.Unit end
        end
        local face = flat.Magnitude > 0 and CFrame.lookAt(Vector3.zero, flat) or CFrame.new()
        r.CFrame = CFrame.new(r.Position + dir * cfg.fly_speed * dt) * face
        r.AssemblyLinearVelocity = Vector3.zero
    end)
end

-- Spinbot (also driven by RAGE)
local spin_prev_autorotate = nil
local function stop_spin()
    if spin_prev_autorotate ~= nil then
        local hum = lp.Character and lp.Character:FindFirstChildOfClass("Humanoid")
        if hum then hum.AutoRotate = spin_prev_autorotate end
    end
    spin_prev_autorotate = nil
end

local function spin_step()
    if not (cfg.spin or cfg.rage) or not me.alive then
        stop_spin()
        return
    end
    if spin_prev_autorotate == nil then
        spin_prev_autorotate = me.hum.AutoRotate
        me.hum.AutoRotate = false
    end
    local deg = cfg.rage and cfg.rage_spin or cfg.spin_speed
    me.hrp.CFrame = me.hrp.CFrame * CFrame.Angles(0, math.rad(deg), 0)
end

-- Infinite jump: velocity based, debounced; JumpRequest and the Humanoid.Jump edge both feed it.
local last_jump, prev_jump_flag, jump_state_for = 0, false, nil
local function do_jump()
    if not cfg.inf_jump or not me.alive then return end
    local t = os.clock()
    if t - last_jump < K.JUMP_DEBOUNCE then return end
    last_jump = t
    if jump_state_for ~= me.hum then
        jump_state_for = me.hum
        pcall(function() me.hum:SetStateEnabled(Enum.HumanoidStateType.Jumping, true) end)
    end
    me.hum:ChangeState(Enum.HumanoidStateType.Jumping)
    local v = me.hrp.AssemblyLinearVelocity
    me.hrp.AssemblyLinearVelocity = Vector3.new(v.X, cfg.jump_power, v.Z)
end
track(UIS.JumpRequest:Connect(guarded("jumprequest", do_jump)))

local function jump_edge_step()
    local flag = me.hum ~= nil and me.hum.Jump
    if flag and not prev_jump_flag then do_jump() end
    prev_jump_flag = flag
end

local function bhop_step()
    if not cfg.bhop or not me.alive then return end
    if me.hum.MoveDirection.Magnitude > 0.1 and me.hum.FloorMaterial ~= Enum.Material.Air then
        me.hum:ChangeState(Enum.HumanoidStateType.Jumping)
    end
end

local walk_orig, walk_hum = nil, nil
local function restore_walk()
    if walk_orig and walk_hum and walk_hum.Parent then walk_hum.WalkSpeed = walk_orig end
    walk_orig, walk_hum = nil, nil
end

local function walk_step()
    if cfg.walk and me.hum then
        if walk_hum ~= me.hum then
            restore_walk()
            walk_hum, walk_orig = me.hum, me.hum.WalkSpeed
        end
        me.hum.WalkSpeed = cfg.walk_value
    elseif walk_orig then
        restore_walk()
    end
end

------------------------------------------------------------------------
-- HEARTBEAT DISPATCHER (every step isolated: one failing feature does not stop the others)
------------------------------------------------------------------------
local steps = {
    {"silent", silent_step}, {"trigger", trigger_step}, {"aura", aura_step},
    {"autoshoot", autoshoot_step}, {"lock_fire", lock_fire_step}, {"tpkill", tpkill_step},
    {"spin", spin_step}, {"jump_edge", jump_edge_step}, {"bhop", bhop_step},
    {"walk", walk_step}, {"esp", esp_step},
}
for _, s in ipairs(steps) do s[2] = guarded(s[1], s[2]) end

track(RS.Heartbeat:Connect(function(dt)
    for _, s in ipairs(steps) do s[2](dt) end
end))

track(Players.PlayerRemoving:Connect(function(p)
    roster[p], fly_cache[p] = nil, nil
    clear_esp(p)
    clear_cham(p)
    if aim_target and aim_target.player == p then aim_target = nil end
end))

------------------------------------------------------------------------
-- PROBE: dump what this build exposes so FIRE.override can be written from facts
------------------------------------------------------------------------
local function probe()
    local lines = {}
    local function add(s) lines[#lines + 1] = s end
    local function is_remote(d) return d:IsA("RemoteEvent") or d:IsA("RemoteFunction") end

    local tool = me.char and me.char:FindFirstChildOfClass("Tool")
    add("equipped tool: " .. (tool and tool:GetFullName() or "none"))
    if tool then
        for _, d in ipairs(tool:GetDescendants()) do
            add("  tool." .. d.ClassName .. " " .. d:GetFullName())
        end
    end
    local bp = lp:FindFirstChildOfClass("Backpack")
    if bp then
        for _, t in ipairs(bp:GetChildren()) do add("backpack: " .. t.ClassName .. " " .. t.Name) end
    end
    if me.char then
        for _, c in ipairs(me.char:GetChildren()) do add("character: " .. c.ClassName .. " " .. c.Name) end
    end
    local n = 0
    for _, d in ipairs(ReplicatedStorage:GetDescendants()) do
        if is_remote(d) then
            n = n + 1
            if n <= 150 then add("remote: " .. d.ClassName .. " " .. d:GetFullName()) end
        end
    end
    add("remotes in ReplicatedStorage: " .. n)
    add("game.PlaceId: " .. tostring(game.PlaceId))

    local text = table.concat(lines, "\n")
    print("[as13 probe]\n" .. text)
    local copied = false
    if setclipboard then copied = pcall(setclipboard, text) end
    toast(#lines .. " Zeilen" .. (copied and " (kopiert)" or " (Konsole)"))
end

------------------------------------------------------------------------
-- UNLOAD
------------------------------------------------------------------------
local function unload()
    for k, v in pairs(cfg) do
        if type(v) == "boolean" then cfg[k] = false end
    end
    state.silent_pos = nil
    stop_spin()
    stop_fly()
    restore_walk()
    for _, name in ipairs({"as13_snap", "as13_aim", "as13_camspin"}) do
        pcall(function() RS:UnbindFromRenderStep(name) end)
    end
    for _, c in ipairs(conns) do pcall(function() c:Disconnect() end) end
    gui:Destroy()
    session.__arsenal_unload = nil
end
session.__arsenal_unload = unload

------------------------------------------------------------------------
-- UI
------------------------------------------------------------------------
local refreshers = {}

local menu_btn = Instance.new("TextButton")
menu_btn.Size = UDim2.new(0, 48, 0, 48)
menu_btn.Position = UDim2.new(1, -58, 0, 70)
menu_btn.BackgroundColor3 = PURPLE
menu_btn.Text = "MENU"
menu_btn.TextColor3 = Color3.new(1, 1, 1)
menu_btn.TextSize = 11
menu_btn.Font = Enum.Font.GothamBold
menu_btn.BorderSizePixel = 0
Instance.new("UICorner", menu_btn).CornerRadius = UDim.new(0, 10)
menu_btn.Parent = gui

local rage_btn = Instance.new("TextButton")
rage_btn.Size = UDim2.new(0, 48, 0, 48)
rage_btn.Position = UDim2.new(1, -58, 0, 124)
rage_btn.TextColor3 = Color3.new(1, 1, 1)
rage_btn.TextSize = 11
rage_btn.Font = Enum.Font.GothamBold
rage_btn.BorderSizePixel = 0
Instance.new("UICorner", rage_btn).CornerRadius = UDim.new(0, 10)
rage_btn.Parent = gui

local function refresh_rage_btn()
    rage_btn.Text = cfg.rage and "RAGE\nON" or "RAGE\nOFF"
    rage_btn.BackgroundColor3 = cfg.rage and RED or Color3.fromRGB(70, 30, 30)
end
refresh_rage_btn()

local pnl = Instance.new("Frame")
pnl.Size = UDim2.new(0, 300, 0, 440)
pnl.Position = UDim2.new(0.5, -150, 0.5, -220)
pnl.BackgroundColor3 = PANEL_BG
pnl.BorderSizePixel = 0
pnl.Visible = false
pnl.Active = true
Instance.new("UICorner", pnl).CornerRadius = UDim.new(0, 10)
do
    local pst = Instance.new("UIStroke", pnl)
    pst.Color = PURPLE
    pst.Thickness = 1.5
end
pnl.Parent = gui

local ttl = Instance.new("TextLabel", pnl)
ttl.Size = UDim2.new(1, 0, 0, 30)
ttl.BackgroundTransparency = 1
ttl.Text = "ARSENAL SUITE v13  (ziehen zum Verschieben)"
ttl.TextColor3 = LILAC
ttl.TextSize = 12
ttl.Font = Enum.Font.GothamBold

local function is_press(i)
    return i.UserInputType == Enum.UserInputType.Touch or i.UserInputType == Enum.UserInputType.MouseButton1
end
local function is_move(i)
    return i.UserInputType == Enum.UserInputType.Touch or i.UserInputType == Enum.UserInputType.MouseMovement
end

do
    local dragging, start, origin = false, nil, nil
    track(ttl.InputBegan:Connect(function(i)
        if is_press(i) then dragging, start, origin = true, i.Position, pnl.Position end
    end))
    track(UIS.InputChanged:Connect(function(i)
        if dragging and is_move(i) then
            local d = i.Position - start
            pnl.Position = UDim2.new(origin.X.Scale, origin.X.Offset + d.X, origin.Y.Scale, origin.Y.Offset + d.Y)
        end
    end))
    track(UIS.InputEnded:Connect(function(i)
        if is_press(i) then dragging = false end
    end))
end

local TAB_ORDER = {"AIM", "ESP", "MOVE", "MISC"}
local tab_frames, tab_buttons = {}, {}

local tbar = Instance.new("Frame", pnl)
tbar.Size = UDim2.new(1, -16, 0, 28)
tbar.Position = UDim2.new(0, 8, 0, 32)
tbar.BackgroundTransparency = 1
Instance.new("UIListLayout", tbar).FillDirection = Enum.FillDirection.Horizontal

local function select_tab(name)
    for k, v in pairs(tab_frames) do v.Visible = k == name end
    for k, v in pairs(tab_buttons) do
        v.BackgroundColor3 = k == name and PURPLE or Color3.fromRGB(30, 30, 38)
        v.TextColor3 = k == name and Color3.new(1, 1, 1) or Color3.fromRGB(160, 160, 180)
    end
end

for _, n in ipairs(TAB_ORDER) do
    local b = Instance.new("TextButton")
    b.Size = UDim2.new(1 / #TAB_ORDER, -2, 1, 0)
    b.BackgroundColor3 = Color3.fromRGB(30, 30, 38)
    b.Text = n
    b.TextColor3 = Color3.fromRGB(160, 160, 180)
    b.TextSize = 12
    b.Font = Enum.Font.GothamBold
    b.BorderSizePixel = 0
    Instance.new("UICorner", b).CornerRadius = UDim.new(0, 6)
    b.Parent = tbar
    tab_buttons[n] = b
    track(b.MouseButton1Click:Connect(function() select_tab(n) end))

    local f = Instance.new("ScrollingFrame")
    f.Size = UDim2.new(1, -16, 1, -72)
    f.Position = UDim2.new(0, 8, 0, 64)
    f.BackgroundTransparency = 1
    f.ScrollBarThickness = 3
    f.BorderSizePixel = 0
    f.AutomaticCanvasSize = Enum.AutomaticSize.Y
    f.CanvasSize = UDim2.new(0, 0, 0, 0)
    f.Visible = false
    local ll = Instance.new("UIListLayout", f)
    ll.Padding = UDim.new(0, 6)
    ll.SortOrder = Enum.SortOrder.LayoutOrder
    f.Parent = pnl
    tab_frames[n] = f
end

track(menu_btn.MouseButton1Click:Connect(function()
    pnl.Visible = not pnl.Visible
    menu_open = pnl.Visible
end))

local function set_rage(v)
    cfg.rage = v
    refresh_rage_btn()
    if refreshers.rage then refreshers.rage() end
    toast(v and "RAGE MODE ON" or "RAGE MODE OFF")
end
track(rage_btn.MouseButton1Click:Connect(function() set_rage(not cfg.rage) end))

-- row builders
local order = 0
local function new_row(parent, height)
    order = order + 1
    local r = Instance.new("Frame")
    r.LayoutOrder = order
    r.Size = UDim2.new(1, 0, 0, height)
    r.BackgroundColor3 = ROW_BG
    r.BorderSizePixel = 0
    Instance.new("UICorner", r).CornerRadius = UDim.new(0, 6)
    r.Parent = parent
    return r
end

local function row_with_button(parent, label)
    local r = new_row(parent, 34)
    local l = Instance.new("TextLabel", r)
    l.Size = UDim2.new(0.62, 0, 1, 0)
    l.Position = UDim2.new(0, 10, 0, 0)
    l.BackgroundTransparency = 1
    l.Text = label
    l.TextColor3 = Color3.new(1, 1, 1)
    l.TextSize = 13
    l.Font = Enum.Font.Gotham
    l.TextXAlignment = Enum.TextXAlignment.Left
    local b = Instance.new("TextButton", r)
    b.Size = UDim2.new(0, 62, 0, 24)
    b.Position = UDim2.new(1, -70, 0.5, -12)
    b.TextSize = 11
    b.Font = Enum.Font.GothamBold
    b.BorderSizePixel = 0
    b.TextColor3 = Color3.new(1, 1, 1)
    Instance.new("UICorner", b).CornerRadius = UDim.new(0, 6)
    return b
end

-- side effects of toggles that cannot live in the per-frame steps
local afk_conn = nil
local on_toggle = {
    rage = function() refresh_rage_btn() end,
    fly = function(v) if v then start_fly() else stop_fly() end end,
    anti_afk = function(v)
        if afk_conn then afk_conn:Disconnect() afk_conn = nil end
        if v then
            afk_conn = track(lp.Idled:Connect(function()
                local vu = game:GetService("VirtualUser")
                vu:CaptureController()
                vu:ClickButton2(Vector2.zero)
            end))
        end
    end,
}

local BUILD = {}

function BUILD.toggle(parent, spec)
    local label, key = spec[2], spec[3]
    local btn = row_with_button(parent, label)
    local function rf()
        btn.Text = cfg[key] and "ON" or "OFF"
        btn.BackgroundColor3 = cfg[key] and Color3.fromRGB(50, 200, 80) or OFF_BG
    end
    refreshers[key] = rf
    track(btn.MouseButton1Click:Connect(function()
        cfg[key] = not cfg[key]
        rf()
        toast(label .. (cfg[key] and " ON" or " OFF"))
        local cb = on_toggle[key]
        if cb then cb(cfg[key]) end
    end))
    rf()
end

function BUILD.cycle(parent, spec)
    local label, key, values, labels = spec[2], spec[3], spec[4], spec[5]
    local btn = row_with_button(parent, label)
    local function rf()
        for i, v in ipairs(values) do
            if v == cfg[key] then btn.Text = labels[i] end
        end
        btn.BackgroundColor3 = PURPLE
    end
    track(btn.MouseButton1Click:Connect(function()
        local idx = 1
        for i, v in ipairs(values) do if v == cfg[key] then idx = i end end
        cfg[key] = values[idx % #values + 1]
        rf()
        aim_target = nil
    end))
    rf()
end

function BUILD.button(parent, spec)
    local btn = row_with_button(parent, spec[2])
    btn.Text = spec[3]
    btn.BackgroundColor3 = spec[5] or PURPLE
    track(btn.MouseButton1Click:Connect(spec[4]))
end

function BUILD.slider(parent, spec)
    local label, key, min, max, step = spec[2], spec[3], spec[4], spec[5], spec[6]
    local r = new_row(parent, 48)

    local l = Instance.new("TextLabel", r)
    l.Size = UDim2.new(1, -20, 0, 20)
    l.Position = UDim2.new(0, 10, 0, 4)
    l.BackgroundTransparency = 1
    l.TextColor3 = Color3.new(1, 1, 1)
    l.TextSize = 12
    l.Font = Enum.Font.Gotham
    l.TextXAlignment = Enum.TextXAlignment.Left

    local hit = Instance.new("TextButton", r)
    hit.Size = UDim2.new(1, -20, 0, 22)
    hit.Position = UDim2.new(0, 10, 0, 24)
    hit.BackgroundTransparency = 1
    hit.Text = ""
    hit.AutoButtonColor = false

    local bar = Instance.new("Frame", hit)
    bar.Size = UDim2.new(1, 0, 0, 6)
    bar.Position = UDim2.new(0, 0, 0.5, -3)
    bar.BackgroundColor3 = Color3.fromRGB(50, 50, 60)
    bar.BorderSizePixel = 0
    Instance.new("UICorner", bar).CornerRadius = UDim.new(0, 3)
    local fill = Instance.new("Frame", bar)
    fill.BackgroundColor3 = PURPLE
    fill.BorderSizePixel = 0
    Instance.new("UICorner", fill).CornerRadius = UDim.new(0, 3)

    local function refresh()
        fill.Size = UDim2.new(math.clamp((cfg[key] - min) / (max - min), 0, 1), 0, 1, 0)
        l.Text = label .. ": " .. tostring(cfg[key])
    end
    local function set_x(x)
        local a = math.clamp((x - bar.AbsolutePosition.X) / math.max(bar.AbsoluteSize.X, 1), 0, 1)
        local v = min + (max - min) * a
        cfg[key] = math.clamp(math.floor(v / step + 0.5) * step, min, max)
        refresh()
    end

    local dragging = false
    track(hit.InputBegan:Connect(function(i)
        if is_press(i) then
            dragging = true
            parent.ScrollingEnabled = false
            set_x(i.Position.X)
        end
    end))
    track(UIS.InputChanged:Connect(function(i)
        if dragging and is_move(i) then set_x(i.Position.X) end
    end))
    track(UIS.InputEnded:Connect(function(i)
        if dragging and is_press(i) then
            dragging = false
            parent.ScrollingEnabled = true
        end
    end))
    refresh()
end

local MENU = {
    AIM = {
        {"toggle", "RAGE MODE", "rage"},
        {"slider", "Rage Spin (°/Frame)", "rage_spin", 10, 90, 5},
        {"slider", "Rage Kamera Spin", "rage_cam", 10, 90, 5},
        {"toggle", "Aimbot", "aim"},
        {"cycle", "Mode", "aim_mode", {"hard", "soft"}, {"HARD", "SOFT"}},
        {"cycle", "Ziel", "aim_bone", {"Head", "HumanoidRootPart"}, {"KOPF", "KÖRPER"}},
        {"slider", "Soft-Lock Radius (px)", "aim_soft_fov", 30, 300, 5},
        {"toggle", "Sticky Target", "aim_sticky"},
        {"toggle", "Team Check", "aim_team_check"},
        {"toggle", "Flyer ignorieren", "aim_skip_fly"},
        {"slider", "Max Höhe über dir", "aim_max_height", 10, 200, 5},
        {"slider", "Vorhalt (ms)", "predict_ms", 0, 400, 10},
        {"toggle", "Feuer bei Lock-On", "lock_fire"},
        {"slider", "Lock-Feuer Delay (ms)", "lock_fire_ms", 20, 300, 10},
        {"toggle", silent_available and "Silent Aim" or "Silent Aim (n/a)", "silent"},
        {"slider", "Silent FOV (px)", "silent_fov", 50, 1500, 50},
        {"toggle", "Triggerbot", "trigger"},
        {"toggle", "Auto-Shoot (jeden)", "autoshoot"},
        {"slider", "Auto-Shoot Reichweite", "auto_range", 50, 1500, 50},
        {"toggle", "Kill Aura", "aura"},
        {"slider", "Aura Reichweite", "aura_range", 5, 40, 1},
        {"toggle", "TP-Kill (hinter Gegner)", "tpkill"},
        {"slider", "TP-Kill Abstand", "tpkill_dist", 2, 15, 1},
    },
    ESP = {
        {"toggle", "ESP + [FLY] Marker", "esp"},
        {"toggle", "Chams (durch Wände)", "chams"},
        {"toggle", "Team Check", "esp_team_check"},
        {"slider", "Max Distanz", "esp_max_dist", 100, 3000, 50},
    },
    MOVE = {
        {"toggle", "Fly", "fly"},
        {"slider", "Fly Speed", "fly_speed", 10, 200, 5},
        {"toggle", "Infinite Jump", "inf_jump"},
        {"slider", "Jump Power", "jump_power", 30, 120, 5},
        {"toggle", "Bhop", "bhop"},
        {"toggle", "Speed (WalkSpeed)", "walk"},
        {"slider", "Speed Wert", "walk_value", 16, 120, 2},
        {"toggle", "Spinbot", "spin"},
        {"slider", "Spin Speed (°/Frame)", "spin_speed", 5, 90, 5},
        {"toggle", "Kamera drehen", "cam_spin"},
        {"slider", "Kamera Spin Speed", "cam_spin_speed", 5, 90, 5},
    },
    MISC = {
        {"toggle", "Anti-AFK", "anti_afk"},
        {"button", "Waffen-Probe (Remotes)", "PROBE", probe},
        {"button", "Script entladen", "UNLOAD", unload, RED},
    },
}

for _, name in ipairs(TAB_ORDER) do
    for _, spec in ipairs(MENU[name]) do
        BUILD[spec[1]](tab_frames[name], spec)
    end
end
select_tab("AIM")

track(lp.CharacterAdded:Connect(function(char)
    aim_target, aim_paused = nil, false
    spin_prev_autorotate = nil
    walk_orig, walk_hum = nil, nil
    jump_state_for = nil
    stop_fly()
    if cfg.fly then
        char:WaitForChild("Humanoid", 5)
        char:WaitForChild("HumanoidRootPart", 5)
        task.wait(1)
        if cfg.fly and lp.Character == char then start_fly() end
    end
end))

toast("Arsenal Suite v13 geladen")
