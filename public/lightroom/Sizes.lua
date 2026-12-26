-- The two small copies every gallery photo has: one for the page, one for the thumbnail. They are made from the finished photo with
-- tools the computer already has (sips on a Mac, PowerShell on Windows). When that does not work, Elevate makes them itself later.
local LrFileUtils = import 'LrFileUtils'
local LrPathUtils = import 'LrPathUtils'
local LrTasks = import 'LrTasks'

local Sizes = { PAGE = 2400, THUMB = 560 }

-- How wide and tall a JPEG is, read from its own header.
function Sizes.of( s )
	if s:byte( 1 ) ~= 0xFF or s:byte( 2 ) ~= 0xD8 then return 0, 0 end
	local i, n = 3, #s
	while i + 8 < n do
		if s:byte( i ) ~= 0xFF then return 0, 0 end
		local m = s:byte( i + 1 )
		if m == 0xFF then
			i = i + 1
		elseif m >= 0xC0 and m <= 0xCF and m ~= 0xC4 and m ~= 0xC8 and m ~= 0xCC then
			return s:byte( i + 7 ) * 256 + s:byte( i + 8 ), s:byte( i + 5 ) * 256 + s:byte( i + 6 )
		else
			i = i + 2 + s:byte( i + 2 ) * 256 + s:byte( i + 3 )
		end
	end
	return 0, 0
end

-- Quotes one word for the shell, so a file name can never be read as a command.
local function word( s )
	if WIN_ENV then return '"' .. s:gsub( '"', '' ) .. '"' end
	return "'" .. s:gsub( "'", "'\\''" ) .. "'"
end

local made = 0
local function spare( ext )
	made = made + 1
	return LrFileUtils.chooseUniqueFileName( LrPathUtils.child( LrPathUtils.getStandardFilePath( 'temp' ), string.format( 'elevate-%d-%d.%s', os.time(), made, ext ) ) )
end

function Sizes.read( path )
	local f = io.open( path, 'rb' )
	if f then
		local s = f:read( '*a' )
		f:close()
		if s then return s end
	end
	return LrFileUtils.exists( path ) and LrFileUtils.readFile( path ) or nil   -- some Windows paths only open this way
end

local function run( path, page, thumb, note, long )
	local cmd
	if WIN_ENV then
		cmd = 'powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File ' .. word( LrPathUtils.child( _PLUGIN.path, 'sizes.ps1' ) )
			.. ' ' .. word( path ) .. ' ' .. word( page ) .. ' ' .. word( thumb ) .. ' ' .. word( note ) .. ' ' .. Sizes.PAGE .. ' ' .. Sizes.THUMB
		cmd = '"' .. cmd .. '"'
	else
		local function sips( from, to, max, quality )
			return '/usr/bin/sips -s format jpeg -s formatOptions ' .. quality .. ( long > max and ' -Z ' .. max or '' ) .. ' ' .. word( from ) .. ' --out ' .. word( to ) .. ' >/dev/null 2>&1'
		end
		cmd = sips( path, page, Sizes.PAGE, 86 ) .. ' && ' .. sips( page, thumb, Sizes.THUMB, 80 ) .. ' && /usr/bin/cksum -o 3 ' .. word( path ) .. ' ' .. word( page ) .. ' > ' .. word( note )
	end
	return LrTasks.execute( cmd ) == 0
end

local function whole( path )
	local s = Sizes.read( path )
	if s and s:byte( 1 ) == 0xFF and s:byte( 2 ) == 0xD8 then return s end
	return nil
end

-- Gives { page, thumb, crc, pageCrc }, or nil when this computer could not make them.
function Sizes.make( path, w, h )
	local page, thumb, note = spare( 'jpg' ), spare( 'jpg' ), spare( 'txt' )
	local out
	local ok = LrTasks.pcall( function()
		if not run( path, page, thumb, note, math.max( w, h ) ) then return end
		local a, b, said = whole( page ), whole( thumb ), Sizes.read( note ) or ''
		if not a or not b then return end
		local pw, ph = Sizes.of( a )
		if pw < 1 or ph < 1 or math.max( pw, ph ) > Sizes.PAGE + 2 then return end
		local nums = {}
		for line in said:gmatch( '[^\r\n]+' ) do nums[ #nums + 1 ] = tonumber( line:match( '^%D*(%d+)' ) ) end
		out = { page = a, thumb = b, crc = nums[ 1 ], pageCrc = nums[ 2 ] }
	end )
	for _, p in ipairs { page, thumb, note } do if LrFileUtils.exists( p ) then LrFileUtils.delete( p ) end end
	return ok and out or nil
end

return Sizes
