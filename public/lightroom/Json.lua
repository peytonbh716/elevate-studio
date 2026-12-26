-- A small JSON reader and writer: only what the add-on needs.
local Json = {}
Json.null = setmetatable( {}, { __tostring = function() return 'null' end } )

local short = { ['"'] = '\\"', ['\\'] = '\\\\', ['\n'] = '\\n', ['\r'] = '\\r', ['\t'] = '\\t' }
local function quote( s )
	return '"' .. s:gsub( '[%c"\\]', function( c ) return short[ c ] or string.format( '\\u%04x', c:byte() ) end ) .. '"'
end

-- Writes a flat table of text, numbers and yes/no.
function Json.write( t )
	local out = {}
	for k, v in pairs( t ) do
		local s
		if type( v ) == 'number' then s = string.format( '%.0f', v ) elseif type( v ) == 'boolean' then s = v and 'true' or 'false' else s = quote( tostring( v ) ) end
		out[ #out + 1 ] = quote( k ) .. ':' .. s
	end
	return '{' .. table.concat( out, ',' ) .. '}'
end

local function utf8( n )
	if n < 0x80 then return string.char( n ) end
	if n < 0x800 then return string.char( 0xC0 + math.floor( n / 64 ), 0x80 + n % 64 ) end
	if n < 0x10000 then return string.char( 0xE0 + math.floor( n / 4096 ), 0x80 + math.floor( n / 64 ) % 64, 0x80 + n % 64 ) end
	return string.char( 0xF0 + math.floor( n / 262144 ), 0x80 + math.floor( n / 4096 ) % 64, 0x80 + math.floor( n / 64 ) % 64, 0x80 + n % 64 )
end

local escapes = { b = '\b', f = '\f', n = '\n', r = '\r', t = '\t' }
local value

local function space( s, i ) return s:find( '[^ \t\r\n]', i ) or #s + 1 end

local function text( s, i )
	local out, at = {}, i + 1
	while true do
		local stop = s:find( '["\\]', at )
		if not stop then error( 'json' ) end
		out[ #out + 1 ] = s:sub( at, stop - 1 )
		if s:sub( stop, stop ) == '"' then return table.concat( out ), stop + 1 end
		local c = s:sub( stop + 1, stop + 1 )
		if c == 'u' then
			local n = tonumber( s:sub( stop + 2, stop + 5 ), 16 ) or error( 'json' )
			at = stop + 6
			if n >= 0xD800 and n < 0xDC00 and s:sub( at, at + 1 ) == '\\u' then
				local low = tonumber( s:sub( at + 2, at + 5 ), 16 ) or error( 'json' )
				n = 0x10000 + ( n - 0xD800 ) * 0x400 + ( low - 0xDC00 )
				at = at + 6
			end
			out[ #out + 1 ] = utf8( n )
		else
			out[ #out + 1 ] = escapes[ c ] or c
			at = stop + 2
		end
	end
end

value = function( s, i )
	i = space( s, i )
	local c = s:sub( i, i )
	if c == '"' then return text( s, i ) end
	if c == '{' then
		local out = {}
		i = space( s, i + 1 )
		if s:sub( i, i ) == '}' then return out, i + 1 end
		while true do
			local k, v
			k, i = text( s, space( s, i ) )
			i = space( s, i )
			if s:sub( i, i ) ~= ':' then error( 'json' ) end
			v, i = value( s, i + 1 )
			out[ k ] = v
			i = space( s, i )
			c = s:sub( i, i )
			i = i + 1
			if c == '}' then return out, i end
			if c ~= ',' then error( 'json' ) end
		end
	end
	if c == '[' then
		local out = {}
		i = space( s, i + 1 )
		if s:sub( i, i ) == ']' then return out, i + 1 end
		while true do
			out[ #out + 1 ], i = value( s, i )
			i = space( s, i )
			c = s:sub( i, i )
			i = i + 1
			if c == ']' then return out, i end
			if c ~= ',' then error( 'json' ) end
		end
	end
	if s:sub( i, i + 3 ) == 'true' then return true, i + 4 end
	if s:sub( i, i + 4 ) == 'false' then return false, i + 5 end
	if s:sub( i, i + 3 ) == 'null' then return Json.null, i + 4 end
	local n = s:match( '^-?%d+%.?%d*[eE]?[+-]?%d*', i )
	if not n then error( 'json' ) end
	return tonumber( n ), i + #n
end

-- Gives nil when the text is not JSON.
function Json.read( s )
	local ok, v = pcall( value, tostring( s or '' ), 1 )
	if ok then return v end
	return nil
end

return Json
