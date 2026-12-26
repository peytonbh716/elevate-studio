-- Talking to Elevate. Every call goes to the one address in Connection.lua, with the key made for this copy of the add-on.
local LrHttp = import 'LrHttp'
local LrTasks = import 'LrTasks'

local Json = require 'Json'
local Connection = require 'Connection'

local Api = { url = Connection.url }

local OFFLINE = 'Elevate could not be reached. Check your internet connection and try again.'

local function headers( kind, more )
	local h = { { field = 'X-Elevate-Key', value = Connection.key }, { field = 'Content-Type', value = kind } }
	for _, x in ipairs( more or {} ) do h[ #h + 1 ] = x end
	return h
end

-- Gives the answer, or nil with words to show and the status.
local function answer( body, info )
	local status = info and info.status
	if not body or not status then return nil, OFFLINE, 0 end
	local got = Json.read( body )
	if status >= 200 and status < 300 and type( got ) == 'table' then return got end
	return nil, type( got ) == 'table' and type( got.error ) == 'string' and got.error or 'Elevate did not accept that. Try again.', status
end

-- A dropped connection or a busy moment is tried again. A clear "no" is not.
local function try( fn )
	local got, why, status
	for n = 1, 4 do
		got, why, status = answer( fn() )
		if got or ( status ~= 0 and status ~= 429 and status < 500 ) then break end
		if n < 4 then LrTasks.sleep( n * 2 ) end
	end
	return got, why, status
end

function Api.get( path ) return try( function() return LrHttp.get( Connection.url .. path, headers( 'application/json' ), 60 ) end ) end
function Api.post( path, t ) return try( function() return LrHttp.post( Connection.url .. path, Json.write( t or {} ), headers( 'application/json' ), 'POST', 60 ) end ) end
function Api.remove( path ) return try( function() return LrHttp.post( Connection.url .. path, '', headers( 'application/json' ), 'DELETE', 60 ) end ) end
function Api.send( path, bytes, crc )
	local more = crc and { { field = 'X-Crc', value = string.format( '%.0f', crc ) } } or nil
	return try( function() return LrHttp.post( Connection.url .. path, bytes, headers( 'image/jpeg', more ), 'POST', 300 ) end )
end

return Api
