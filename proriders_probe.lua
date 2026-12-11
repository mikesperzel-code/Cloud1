-- ProRiders structure probe | Delta iOS | Roblox (executor-side Luau)
-- Dumps place identity, seat/vehicle data, leaderstats and remotes. Output goes to console and clipboard.

local Players = game:GetService("Players")
local RepStorage = game:GetService("ReplicatedStorage")
local Marketplace = game:GetService("MarketplaceService")
local WS = game:GetService("Workspace")
local lp = Players.LocalPlayer

local MAX_REMOTES, MAX_CHILDREN, MAX_ATTR = 200, 60, 40
local lines = {}
local function add(s) lines[#lines + 1] = s end

local function attrs(inst)
    local out, n = {}, 0
    for k, v in pairs(inst:GetAttributes()) do
        n = n + 1
        if n > MAX_ATTR then break end
        out[#out + 1] = k .. "=" .. tostring(v)
    end
    return table.concat(out, ", ")
end

-- identity
add("PlaceId: " .. tostring(game.PlaceId) .. "  GameId: " .. tostring(game.GameId))
local ok, info = pcall(function() return Marketplace:GetProductInfo(game.PlaceId) end)
add("Name: " .. ((ok and info and info.Name) or "unknown"))

-- local character, seat, vehicle
local char = lp.Character
local hum = char and char:FindFirstChildOfClass("Humanoid")
local seat = hum and hum.SeatPart
add("--- seat ---")
if seat then
    add("SeatPart: " .. seat.ClassName .. " " .. seat:GetFullName())
    if seat:IsA("VehicleSeat") then
        add(("VehicleSeat MaxSpeed=%s Torque=%s TurnSpeed=%s"):format(
            tostring(seat.MaxSpeed), tostring(seat.Torque), tostring(seat.TurnSpeed)))
    end
    local a = attrs(seat)
    if a ~= "" then add("seat attributes: " .. a) end
    local vehicle = seat:FindFirstAncestorOfClass("Model")
    if vehicle then
        add("vehicle model: " .. vehicle:GetFullName())
        local va = attrs(vehicle)
        if va ~= "" then add("vehicle attributes: " .. va) end
        local n = 0
        for _, d in ipairs(vehicle:GetDescendants()) do
            if d:IsA("Constraint") or d:IsA("BodyMover") or d:IsA("ValueBase")
                or d:IsA("RemoteEvent") or d:IsA("RemoteFunction") or d:IsA("Script")
                or d:IsA("LocalScript") or d:IsA("ModuleScript") then
                n = n + 1
                if n <= MAX_CHILDREN then add("  " .. d.ClassName .. " " .. d:GetFullName()) end
            end
        end
        add("vehicle relevant descendants: " .. n)
    end
else
    add("not seated (sit on the e-scooter first, then run the probe again)")
end

-- character state
if hum then
    add(("Humanoid WalkSpeed=%s JumpPower=%s JumpHeight=%s"):format(
        tostring(hum.WalkSpeed), tostring(hum.JumpPower), tostring(hum.JumpHeight)))
end

-- leaderstats
add("--- leaderstats ---")
local ls = lp:FindFirstChild("leaderstats")
if ls then
    for _, v in ipairs(ls:GetChildren()) do add(v.ClassName .. " " .. v.Name .. " = " .. tostring(v.Value)) end
else
    add("none")
end

-- remotes
add("--- remotes (ReplicatedStorage) ---")
local n = 0
for _, d in ipairs(RepStorage:GetDescendants()) do
    if d:IsA("RemoteEvent") or d:IsA("RemoteFunction") then
        n = n + 1
        if n <= MAX_REMOTES then add(d.ClassName .. " " .. d:GetFullName()) end
    end
end
add("total remotes: " .. n)

-- workspace top level
add("--- workspace top level ---")
for i, c in ipairs(WS:GetChildren()) do
    if i > MAX_CHILDREN then add("...") break end
    add(c.ClassName .. " " .. c.Name)
end

local text = table.concat(lines, "\n")
print("[proriders probe]\n" .. text)
local copied = false
if setclipboard then copied = pcall(setclipboard, text) end
print("[proriders probe] " .. #lines .. " lines" .. (copied and ", copied to clipboard" or ""))
